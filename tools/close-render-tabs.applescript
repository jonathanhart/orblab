-- Close Chrome tabs whose URL contains the given text. Walks tabs back to front, because closing
-- a tab shifts the index of every tab after it.   osascript tools/close-render-tabs.applescript <text> [<keep>]
on run argv
  set needle to item 1 of argv
  set keep to ""
  if (count of argv) > 1 then set keep to item 2 of argv
  tell application "Google Chrome"
    repeat with w in windows
      set n to count of tabs of w
      repeat with i from n to 1 by -1
        set u to URL of tab i of w
        if u contains needle and (keep is "" or u does not contain keep) then close tab i of w
      end repeat
    end repeat
  end tell
end run
