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
- **Align to a shared grid.** Set the side inset to 5% of viewport width, clamped to 16–32px. Use 4px spacing increments and 44px touch targets. Fit equal camera actions to the painting width. At 840px or in short landscape layouts, put the painting and text in adjacent columns with a 1.35 to 1 ratio.
- **Keep reading stable.** Give phone details the entire viewport. Center the headword between two 44px controls, with Back and Favorite pinned. Long titles scroll below the controls. Put the fold action above the image so it stays under the thumb.
- **Keep light transparent.** The home title has a transparent canvas with 42 moving filaments interpolated from a 73 by 8 lattice. Draw at most 20 times a second and suspend while covered. Render one still state for reduced motion. Use fluidLight(canvas) for a reusable time-based drawing function. Keep it away from recognition and reading.

## Review in motion

Serve the production build and set SORA_URL to its local URL. Install Playwright’s FFmpeg and Chromium at /usr/bin/chromium. Run node scripts/motion-test.mjs to record opening the camera using an imported photo, adding a pin, opening Gallery, folding a photo, scrolling and going back. MOVIE specifies the WebM output. W, H and THEME control the viewport and theme. With RECOGNIZE=1 and PHOTO set to a recognizable local photo the test uses English recognition instead of manual entry.

Watch the transitions at normal speed and inspect the frames around state changes. Check the title, touch positions, and Gallery on return. Run node scripts/design-test.mjs for long labels, keyboard focus, narrow and wide Settings, empty Gallery, search and selection.
