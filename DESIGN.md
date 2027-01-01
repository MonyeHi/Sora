# Yobina interaction principles

These defaults come from the camera, Gallery and offline status screens. Apply them to new screens unless the task calls for an exception.

- **Keep the target in place.** Hiding a label removes its words and stem. Its dot stays at the same coordinates. A text-only card keeps its word because it has no visual target.
- **Align by meaning.** Put a word and its smaller translation on one baseline. Center an icon or status dot on the text line. Check Latin and CJK combinations in both themes at phone widths.
- **Give orange a job.** Use it for the camera action and the object it points to. Keep secondary actions neutral. Reserve green for availability and red for destructive actions. Pair status colors with text and maintain at least 4.5 to 1 contrast for normal text.
- **Keep a temporary choice local.** The Gallery eye sets the saved preference. Opening a tagged photo reveals just its word. Closing it restores the previous view without rebuilding thumbnails or moving the scroll position.
- **Show the actual state.** Playback, downloads and offline readiness follow the underlying operation. Keep controls in place as they change, and honor reduced motion.
- **One surface per task.** Use a heading, space and a divider to group related settings. Keep the common choice visible. Disclose advanced actions in place and keep the way back reachable.
- **Protect the viewfinder.** Put controls around the subject. Hold a recognition result until the user acts. Separate photo visibility, label visibility and deletion with individual touch targets.
- **Make changes reversible.** Back leaves the innermost mode first. Keep focus visible with the keyboard. Reverse interrupted disclosure animations from their current height and allow native behavior with reduced motion.
- **Keep atmosphere behind the artwork.** The home light is a transparent field computed once during idle time. Eight waves displace sample positions along a curl field. Only the resulting layer moves. Keep this effect away from the camera, saved images and reading surfaces.

## Review

Run scripts/design-test.mjs against a built site with SORA_URL set to its local URL. Check long labels, focus, narrow and wide Settings, empty Gallery, search and selection. Also review both themes with the English, Japanese and Chinese interfaces and test interrupted actions on a phone.
