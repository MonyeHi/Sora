# Yobina interaction principles

These defaults come from the camera, Gallery and offline status screens. Apply them to new screens unless the task calls for an exception.

- **Keep the target in place.** Hiding a label removes its words and stem. Its dot stays at the same coordinates. A text-only card keeps its word because it has no visual target.
- **Align by meaning.** Put a word and its smaller translation on one baseline. Center an icon or status dot on the text line. Check Latin and CJK combinations in both themes at phone widths.
- **Give orange a job.** Use it for the camera action, the pin, and active settings. Take light and dark values from tokens.css. Keep secondary actions neutral. Reserve green for availability and red for destructive actions. Pair status colors with text and maintain at least 4.5 to 1 contrast for normal text.
- **Keep a temporary choice local.** The Gallery eye sets the saved preference. Opening a tagged photo reveals just its word. Closing it restores the previous view without rebuilding thumbnails or moving the scroll position.
- **Show the actual state.** Playback, downloads and offline readiness follow the underlying operation. Keep controls in place as they change, and honor reduced motion.
- **One surface per task.** Use a heading, space and a divider to group related settings. Keep the common choice visible. Disclose advanced actions in place and keep the way back reachable.
- **Protect the viewfinder.** Put controls around the subject. Hold a recognition result until the user acts. Separate photo visibility, label visibility and deletion with individual touch targets.
- **Make changes reversible.** Back leaves the innermost mode first. Keep focus visible with the keyboard. Reverse interrupted disclosure animations from their current height and allow native behavior with reduced motion.
- **Fit the available height.** Subtract the header and safe areas from the dynamic viewport. Reserve the title, actions and status first. Let the painting shrink before reducing reading size. Leave enough scroll room for large text, open forms and errors.
- **Balance by visual weight.** The 5% side inset stops growing at 32px. A small optical offset brings the first visible stroke of the title onto the painting edge. The camera action gets three parts of the available width to Import’s two, subject to label width. On wide screens the painting gets about 59% of the space between the margins and column gap. These are adjustable composition choices, tested against content and reach.
- **Make each section direct.** General contains language and speech. Camera contains capture, label and privacy controls. Account & data contains sign-in, sync and backup actions. Back returns to Home in one step. Tabs can be traversed using arrows, Home and End.
- **Keep reading stable.** Give phone details the entire viewport. Center the headword between two 44px controls, with Back and Favorite pinned. Long titles scroll below the controls. Put the fold action above the image so it stays under the thumb.
- **Keep light transparent.** Use Sunset cloud with seed 79. Preserve the peach and slate palette throughout the day while varying illumination slightly by local time. Mask highlights beneath text, especially on dark surfaces. The Home canvas has a 64,000-pixel budget. Pause when covered and draw a static state for reduced motion or unavailable WebGL. Keep the shader away from camera and reading surfaces.

## Review in motion

Serve the production build and set SORA_URL to its local URL. Install Playwright’s FFmpeg and Chromium at /usr/bin/chromium. Run node scripts/motion-test.mjs to record opening the camera using an imported photo, adding a pin, opening Gallery, folding a photo, scrolling and going back. MOVIE specifies the WebM output. W, H and THEME control the viewport and theme. With RECOGNIZE=1 and PHOTO set to a recognizable local photo the test uses English recognition instead of manual entry.

Watch the transitions at normal speed and inspect the frames around state changes. Check the title, touch positions, and Gallery on return. Run node scripts/design-test.mjs for long labels, keyboard focus, narrow and wide Settings, empty Gallery, search and selection.

Run node scripts/fit-test.mjs for viewport and keyboard checks. Use scripts/visual-review.mjs to inspect actual rendered combinations. The default test session blocks service workers, so use INSTALL=1 with motion-test.mjs to review the installed state.
