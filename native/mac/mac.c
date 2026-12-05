// macOS platform layer: Cocoa through the Objective-C runtime (no .m files), OpenGL 4.1 core, AudioQueue. arm64 only (NSRect returns).
// The window is a centred square as tall as the visible screen allows, never fullscreen (macOS gives fullscreen its own Space).
#define GL_SILENCE_DEPRECATION
#include <dlfcn.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <objc/objc.h>
#include <objc/runtime.h>
#include <objc/message.h>
#include <CoreGraphics/CoreGraphics.h>
#include <OpenGL/gl3.h>
#include <AudioToolbox/AudioToolbox.h>
#include "../core/plat.h"
#include "../core/sim.h"
#include "data.h"

extern int demo_run(void); extern void demo_end_ansi(void);
#ifdef T1CAP
extern void demo_frame(double sec, int aa, uint8_t *rgb); extern void demo_capture_text(const char *name, uint32_t *out);
extern void demo_capture_notes(const char *path), demo_capture_audio(const char *path);
#endif

#define CLS(n) ((id)objc_getClass(n))
#define SEL(n) sel_registerName(n)
#define M0(r, o, s) ((r(*)(id, SEL))objc_msgSend)(o, SEL(s))
static id send(id o, const char *s) { return M0(id, o, s); }
static id send_id(id o, const char *s, id a) { return ((id(*)(id, SEL, id))objc_msgSend)(o, SEL(s), a); }
static id send_long(id o, const char *s, long a) { return ((id(*)(id, SEL, long))objc_msgSend)(o, SEL(s), a); }

static id app, win, view, glctx;
static int bw, bh, closed;
static GLuint progOrb, progBlit, vao, texOrb, texFL, texText, texFbo, fbo;

// ---------- clock ----------
double plat_now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec + t.tv_nsec * 1e-9; }

// ---------- GL ----------
static GLuint compile(GLenum type, const char *src) {
  GLuint s = glCreateShader(type); glShaderSource(s, 1, &src, 0); glCompileShader(s);
  GLint ok; glGetShaderiv(s, GL_COMPILE_STATUS, &ok);
  if (!ok) { char log[2048]; glGetShaderInfoLog(s, sizeof log, 0, log); fprintf(stderr, "track01: shader error: %s\n", log); exit(1); }
  return s;
}
static GLuint program(const char *vs, const char *fs) {
  GLuint p = glCreateProgram(); glAttachShader(p, compile(GL_VERTEX_SHADER, vs)); glAttachShader(p, compile(GL_FRAGMENT_SHADER, fs)); glLinkProgram(p); return p;
}
static const char VS[] = "#version 410 core\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}";
static const char FS_BLIT[] = "#version 410 core\nuniform sampler2D s;uniform vec2 r,o;uniform float f;out vec4 c;void main(){vec2 q=(gl_FragCoord.xy-o)/r;if(f>.5)q.y=1.-q.y;c=vec4(texture(s,q).rgb,1);}";
static GLuint tex(GLint filter) {
  GLuint t; glGenTextures(1, &t); glBindTexture(GL_TEXTURE_2D, t);
  glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, filter); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, filter);
  glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE); return t;
}
static void gl_init(void) {
  progOrb = program(VS, HEX_FS); progBlit = program(VS, FS_BLIT);
  glGenVertexArrays(1, &vao); glBindVertexArray(vao);
  glPixelStorei(GL_UNPACK_ALIGNMENT, 1);
  glActiveTexture(GL_TEXTURE0); texOrb = tex(GL_LINEAR); glTexImage2D(GL_TEXTURE_2D, 0, GL_R8, W, W, 0, GL_RED, GL_UNSIGNED_BYTE, 0);
  glActiveTexture(GL_TEXTURE1); texFL = tex(GL_LINEAR); glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, W, W, 0, GL_RGBA, GL_UNSIGNED_BYTE, 0);
  glActiveTexture(GL_TEXTURE2); texText = tex(GL_NEAREST); glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, 720, 400, 0, GL_RGBA, GL_UNSIGNED_BYTE, 0);
  glActiveTexture(GL_TEXTURE3); texFbo = tex(GL_LINEAR); glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, W, W, 0, GL_RGBA, GL_UNSIGNED_BYTE, 0);
  glGenFramebuffers(1, &fbo); glBindFramebuffer(GL_FRAMEBUFFER, fbo); glFramebufferTexture2D(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, texFbo, 0);
  glBindFramebuffer(GL_FRAMEBUFFER, 0);
}
static void blit(int unit, int x, int y, int w, int h, int flip) {
  glViewport(x, y, w, h); glUseProgram(progBlit);
  glUniform1i(glGetUniformLocation(progBlit, "s"), unit); glUniform2f(glGetUniformLocation(progBlit, "r"), (float)w, (float)h);
  glUniform2f(glGetUniformLocation(progBlit, "o"), (float)x, (float)y); glUniform1f(glGetUniformLocation(progBlit, "f"), (float)flip);
  glDrawArrays(GL_TRIANGLES, 0, 3);
}
static void window_size(void) {
  if (!view) { bw = bh = W; return; }
  CGRect b = M0(CGRect, view, "bounds"); CGRect r = ((CGRect(*)(id, SEL, CGRect))objc_msgSend)(view, SEL("convertRectToBacking:"), b);
  bw = (int)r.size.width; bh = (int)r.size.height;
}
static void flip_rows(const uint8_t *src, uint8_t *dst, int w, int h, int bpp) { for (int y = 0; y < h; y++) memcpy(dst + y * w * bpp, src + (h - 1 - y) * w * bpp, w * bpp); }
static uint8_t fo[W * W], ff[W * W * 4];
static void orb_to_fbo(const uint8_t *orb, const uint8_t *fl, const OrbFrame *f) {
  flip_rows(orb, fo, W, W, 1); flip_rows(fl, ff, W, W, 4);
  glActiveTexture(GL_TEXTURE0); glBindTexture(GL_TEXTURE_2D, texOrb); glTexSubImage2D(GL_TEXTURE_2D, 0, 0, 0, W, W, GL_RED, GL_UNSIGNED_BYTE, fo);
  glActiveTexture(GL_TEXTURE1); glBindTexture(GL_TEXTURE_2D, texFL); glTexSubImage2D(GL_TEXTURE_2D, 0, 0, 0, W, W, GL_RGBA, GL_UNSIGNED_BYTE, ff);
  glBindFramebuffer(GL_FRAMEBUFFER, fbo); glViewport(0, 0, W, W); glUseProgram(progOrb);
#define U(n) glGetUniformLocation(progOrb, n)
  glUniform1i(U(UN_uOrb), 0); glUniform1i(U(UN_uFL), 1);
  glUniform2f(U(UN_uRes), W, W); glUniform1f(U(UN_uT), f->t); glUniform1f(U(UN_uHitT), f->hitT); glUniform1f(U(UN_uAA), (float)f->aa); glUniform1f(U(UN_uKey), f->key);
  glUniform1f(U(UN_uKeyStep), f->keyStep); glUniform4fv(U(UN_uVoices), 1, f->voices); glUniform4fv(U(UN_uRibY), 1, f->ribY); glUniform4fv(U(UN_uRibK), 1, f->ribK);
  glUniform4fv(U(UN_uPluck), 1, f->pluck); glUniform1f(U(UN_uKick), f->kick);
  glUniform1f(U(UN_uBeat), f->beat); glUniform1f(U(UN_uBright), f->bright); glUniform1f(U(UN_uSpin), f->spin); glUniform1f(U(UN_uPitch), f->pitch);
  glUniform1f(U(UN_uRoll), f->roll); glUniform2f(U(UN_uCam), f->cam[0], f->cam[1]); glUniform1f(U(UN_uFade), f->fade);
  glDrawArrays(GL_TRIANGLES, 0, 3);
  glBindFramebuffer(GL_FRAMEBUFFER, 0);
}
#ifdef T1TEST
static void t1_shot(void);
#endif
static void flush(void) {
#ifdef T1TEST
  t1_shot();
#endif
  ((void(*)(id, SEL))objc_msgSend)(glctx, SEL("flushBuffer")); }
void plat_present_orb(const uint8_t *orb, const uint8_t *fl, const OrbFrame *f) {
  window_size(); orb_to_fbo(orb, fl, f);
  glViewport(0, 0, bw, bh); glClearColor(0, 0, 0, 1); glClear(GL_COLOR_BUFFER_BIT);
  int s = bw < bh ? bw : bh;
  blit(3, (bw - s) / 2, (bh - s) / 2, s, s, 0); flush();
}
void plat_present_text(const uint32_t *px) {
  window_size();
  glActiveTexture(GL_TEXTURE2); glBindTexture(GL_TEXTURE_2D, texText); glTexSubImage2D(GL_TEXTURE_2D, 0, 0, 0, 720, 400, GL_RGBA, GL_UNSIGNED_BYTE, px);
  glViewport(0, 0, bw, bh); glClearColor(0, 0, 0, 1); glClear(GL_COLOR_BUFFER_BIT);
  int s = bw < bh ? bw : bh, h = s * 3 / 4;
  blit(2, (bw - s) / 2, (bh - h) / 2, s, h, 1); flush(); // the text is stored top row first
}
void plat_capture_orb(const uint8_t *orb, const uint8_t *fl, const OrbFrame *f, uint8_t *rgb) {
  orb_to_fbo(orb, fl, f);
  glBindFramebuffer(GL_FRAMEBUFFER, fbo); static uint8_t px[W * W * 4]; glReadPixels(0, 0, W, W, GL_RGBA, GL_UNSIGNED_BYTE, px); glBindFramebuffer(GL_FRAMEBUFFER, 0);
  for (int y = 0; y < W; y++) for (int x = 0; x < W; x++) for (int c = 0; c < 3; c++) rgb[(y * W + x) * 3 + c] = px[((W - 1 - y) * W + x) * 4 + c];
}

// ---------- window and events ----------
static void make_gl(int with_window) {
  uint32_t attrs[] = {5, 8, 24, 99, 0x4100, 0};
  id pf = ((id(*)(id, SEL, const uint32_t *))objc_msgSend)(send(CLS("NSOpenGLPixelFormat"), "alloc"), SEL("initWithAttributes:"), attrs);
  if (!pf) { fprintf(stderr, "track01: no OpenGL 4.1 core pixel format\n"); exit(1); }
  glctx = ((id(*)(id, SEL, id, id))objc_msgSend)(send(CLS("NSOpenGLContext"), "alloc"), SEL("initWithFormat:shareContext:"), pf, nil);
  if (with_window) {
    ((void(*)(id, SEL, BOOL))objc_msgSend)(view, SEL("setWantsBestResolutionOpenGLSurface:"), YES);
    send_id(glctx, "setView:", view);
  }
  send(glctx, "makeCurrentContext");
  if (with_window) { GLint one = 1; ((void(*)(id, SEL, const GLint *, long))objc_msgSend)(glctx, SEL("setValues:forParameter:"), &one, 222); }
  gl_init();
}
static void make_window(const char *title) {
  id pool = send(send(CLS("NSAutoreleasePool"), "alloc"), "init"); (void)pool;
  app = send(CLS("NSApplication"), "sharedApplication");
  send_long(app, "setActivationPolicy:", 0);
  id screen = send(CLS("NSScreen"), "mainScreen");
  CGRect vis = M0(CGRect, screen, "visibleFrame");
  double s = vis.size.height - 30; if (s > vis.size.width) s = vis.size.width;
  CGRect rect = {{vis.origin.x + (vis.size.width - s) / 2, vis.origin.y}, {s, s}};
  win = ((id(*)(id, SEL, CGRect, unsigned long, unsigned long, BOOL))objc_msgSend)(send(CLS("NSWindow"), "alloc"), SEL("initWithContentRect:styleMask:backing:defer:"), rect, 1 | 2 | 4, 2, NO);
  ((void(*)(id, SEL, BOOL))objc_msgSend)(win, SEL("setReleasedWhenClosed:"), NO);
  send_long(win, "setCollectionBehavior:", 1 << 9); // FullScreenNone: the green button must never make a Space
  send_id(win, "setTitle:", ((id(*)(id, SEL, const char *))objc_msgSend)(CLS("NSString"), SEL("stringWithUTF8String:"), title));
  CGRect fr = M0(CGRect, win, "frame");
  if (fr.size.height > vis.size.height) { s -= fr.size.height - vis.size.height; ((void(*)(id, SEL, CGSize))objc_msgSend)(win, SEL("setContentSize:"), (CGSize){s, s}); fr = M0(CGRect, win, "frame"); }
  ((void(*)(id, SEL, CGPoint))objc_msgSend)(win, SEL("setFrameOrigin:"), (CGPoint){vis.origin.x + (vis.size.width - fr.size.width) / 2, vis.origin.y + vis.size.height - fr.size.height});
  view = send(win, "contentView");
#ifdef T1TEST
  send(win, "orderFrontRegardless"); // in front, but never key: it must not take anyone's keystrokes
#else
  send_id(win, "makeKeyAndOrderFront:", nil);
#endif
#ifndef T1TEST
  ((void(*)(id, SEL, BOOL))objc_msgSend)(app, SEL("activateIgnoringOtherApps:"), YES);
#endif
  send(app, "finishLaunching");
  make_gl(1);
}
#ifdef T1TEST
static double t1_start;
static int t1_scripted(Ev *e) { // T1KEYS="3.5:enter,40:esc,60:x": key presses at seconds since launch (never System Events)
  static char *keys; static int init; if (!init) { init = 1; const char *k = getenv("T1KEYS"); keys = k ? strdup(k) : 0; t1_start = plat_now(); }
  if (!keys || !*keys) return 0;
  double at = atof(keys); if (plat_now() - t1_start < at) return 0;
  char *c = strchr(keys, ':'), *end = strchr(keys, ','); if (!c) return 0;
  e->type = EV_KEY; e->key = !strncmp(c + 1, "enter", 5) ? K_ENTER : !strncmp(c + 1, "esc", 3) ? K_ESC : !strncmp(c + 1, "up", 2) ? K_UP : !strncmp(c + 1, "down", 4) ? K_DOWN : !strncmp(c + 1, "right", 5) ? K_RIGHT : K_OTHER;
  e->ch = 0; if (c[1] == '\'') { e->key = K_OTHER; e->ch = (unsigned char)c[2]; } else if (!strncmp(c + 1, "back", 4)) e->key = K_BACK; // 't:'x' types x
  if (!strncmp(c + 1, "click", 5)) { e->type = EV_CLICK; e->x = 0.5; e->y = 0.5; }
  fprintf(stderr, "[%.1f] key %.*s\n", plat_now() - t1_start, (int)((end ? end : c + strlen(c)) - c - 1), c + 1);
  keys = end ? end + 1 : keys + strlen(keys); return 1;
}
static void t1_shot(void) { // T1SHOTS="30:/tmp/a.ppm,60:/tmp/b.ppm"
  static char *s; static int init; if (!init) { init = 1; const char *k = getenv("T1SHOTS"); s = k ? strdup(k) : 0; }
  if (!s || !*s || plat_now() - t1_start < atof(s)) return;
  char *c = strchr(s, ':'), *end = strchr(s, ','); if (!c) return; if (end) *end = 0;
  static uint8_t *px; px = realloc(px, bw * bh * 4); glReadPixels(0, 0, bw, bh, GL_RGBA, GL_UNSIGNED_BYTE, px);
  FILE *f = fopen(c + 1, "wb"); fprintf(f, "P6\n%d %d\n255\n", bw, bh);
  for (int y = bh - 1; y >= 0; y--) for (int x = 0; x < bw; x++) fwrite(px + (y * bw + x) * 4, 1, 3, f);
  fclose(f); fprintf(stderr, "[%.1f] shot %s\n", plat_now() - t1_start, c + 1); s = end ? end + 1 : s + strlen(s);
}
#endif
int plat_poll(Ev *e) {
#ifdef T1TEST
  if (t1_scripted(e)) return 1;
#endif
  static id mode; if (!mode) mode = *(id *)dlsym(RTLD_DEFAULT, "NSDefaultRunLoopMode");
  for (;;) {
    if (closed) { e->type = EV_CLOSE; return 1; }
    BOOL vis = M0(BOOL, win, "isVisible"), mini = M0(BOOL, win, "isMiniaturized");
    if (!vis && !mini) { closed = 1; e->type = EV_CLOSE; return 1; }
    id ev = ((id(*)(id, SEL, unsigned long, id, id, BOOL))objc_msgSend)(app, SEL("nextEventMatchingMask:untilDate:inMode:dequeue:"), ~0UL, nil, mode, YES);
    if (!ev) return 0;
    unsigned long type = M0(unsigned long, ev, "type");
#ifdef T1TEST
    if (type == 10 || type == 1) continue; // real input is ignored in test builds
#endif
    if (type == 10) { // key down
      if (M0(unsigned long, ev, "modifierFlags") & ((1UL << 20) | (1UL << 18) | (1UL << 19)) || M0(BOOL, ev, "isARepeat")) continue; // Cmd, Ctrl or Alt held (Cmd-Tab away), or a key held down: never "press any key"
      unsigned short kc = M0(unsigned short, ev, "keyCode"); e->type = EV_KEY; e->key = kc == 53 ? K_ESC : kc == 36 || kc == 76 ? K_ENTER : kc == 126 ? K_UP : kc == 125 ? K_DOWN : kc == 123 ? K_LEFT : kc == 124 ? K_RIGHT : kc == 48 ? K_TAB : kc == 51 ? K_BACK : K_OTHER;
      e->ch = 0; { id s = M0(id, ev, "characters"); if (s) { const char *u = ((const char *(*)(id, SEL))objc_msgSend)(s, SEL("UTF8String")); if (u && u[0] && !u[1]) e->ch = (unsigned char)u[0]; } }
      return 1;
    }
    if (type == 1 && M0(id, ev, "window") == win) { // left mouse down
      CGPoint p = M0(CGPoint, ev, "locationInWindow"); CGRect b = M0(CGRect, view, "bounds");
      if (p.y <= b.size.height) { e->type = EV_CLICK; e->x = p.x / b.size.width; e->y = (b.size.height - p.y) / b.size.height; return 1; }
    }
    send_id(app, "sendEvent:", ev);
  }
}
void plat_exit_window(void) { if (win) { ((void(*)(id, SEL, id))objc_msgSend)(win, SEL("close"), nil); send(app, "updateWindows"); } }

// ---------- audio ----------
static AudioQueueRef aq; static const float *aL, *aR; static int aN; static volatile int apos; static int running;
static void fill(void *u, AudioQueueRef q, AudioQueueBufferRef b) {
  float *o = b->mAudioData; int n = b->mAudioDataBytesCapacity / 8;
  for (int i = 0; i < n; i++) { int p = apos + i; o[2 * i] = p < aN ? aL[p] : 0; o[2 * i + 1] = p < aN ? aR[p] : 0; }
  apos += n; b->mAudioDataByteSize = n * 8; AudioQueueEnqueueBuffer(q, b, 0, 0);
}
void plat_audio_start(const float *L, const float *R, int n, int silent) {
  aL = L; aR = R; aN = n; apos = 0; running = 0;
  AudioStreamBasicDescription f = {48000, kAudioFormatLinearPCM, kAudioFormatFlagIsFloat | kAudioFormatFlagIsPacked, 8, 1, 8, 2, 32, 0};
  if (AudioQueueNewOutput(&f, fill, 0, 0, 0, 0, &aq)) { aq = 0; return; }
  for (int i = 0; i < 3; i++) { AudioQueueBufferRef b; AudioQueueAllocateBuffer(aq, 8192 * 8, &b); fill(0, aq, b); }
  if (silent) AudioQueueSetParameter(aq, kAudioQueueParam_Volume, 0);
  running = AudioQueueStart(aq, 0) == 0;
}
double plat_audio_time(void) {
  if (!aq || !running) return -1;
  AudioTimeStamp ts; if (AudioQueueGetCurrentTime(aq, 0, &ts, 0) || !(ts.mFlags & kAudioTimeStampSampleTimeValid)) return -1;
  return ts.mSampleTime / 48000.0;
}
void plat_audio_stop(void) { if (aq) { AudioQueueStop(aq, true); AudioQueueDispose(aq, true); aq = 0; } running = 0; }

// ---------- main ----------
static void ppm(const char *path, const uint8_t *rgb, int w, int h) { FILE *f = fopen(path, "wb"); fprintf(f, "P6\n%d %d\n255\n", w, h); fwrite(rgb, 3, w * h, f); fclose(f); }
int main(int argc, char **argv) {
#ifdef T1CAP // headless captures for the checks in tools/; the release is built without them
  if (argc >= 2 && !strcmp(argv[1], "--ansi")) { demo_end_ansi(); return 0; }
  if (argc >= 3 && !strcmp(argv[1], "--notes")) { demo_capture_notes(argv[2]); return 0; }
  if (argc >= 3 && !strcmp(argv[1], "--audio")) { demo_capture_audio(argv[2]); return 0; }
  if (argc >= 4 && !strcmp(argv[1], "--frame")) { // --frame <seconds> out.ppm [--aa N]: one orb frame, offscreen
    int aa = argc >= 6 && !strcmp(argv[4], "--aa") ? atoi(argv[5]) : 4; static uint8_t rgb[W * W * 3];
    make_gl(0); demo_frame(atof(argv[2]), aa, rgb); ppm(argv[3], rgb, W, W); return 0;
  }
  if (argc >= 4 && !strcmp(argv[1], "--text")) { // --text setup|intro|credits|credits-top|dos out.ppm: a text-mode screen, software only
    static uint32_t px[720 * 400]; static uint8_t rgb[720 * 400 * 3]; demo_capture_text(argv[2], px);
    for (int i = 0; i < 720 * 400; i++) { rgb[i * 3] = px[i] & 255; rgb[i * 3 + 1] = px[i] >> 8 & 255; rgb[i * 3 + 2] = px[i] >> 16 & 255; }
    ppm(argv[3], rgb, 720, 400); return 0;
  }
#endif
  make_window(GROUP[0] ? GROUP : "Track 01");
  demo_run();
  plat_audio_stop(); plat_exit_window();
  demo_end_ansi();
  return 0;
}
