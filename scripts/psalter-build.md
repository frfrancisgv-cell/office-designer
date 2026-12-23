You are building, unattended, in a worktree of office-designer (a Next.js app that makes booklets of one office of the Liturgy of the Hours). Read README.md first.

It takes its texts and shared code from another project, englishPsalter, which makes the whole psalter book. Most of that is copied by a hook. The list below is what could not be copied and has to be built here: a setting that is new or changed there, or a function this app keeps by hand. A copy of englishPsalter at the right commit is in `./psalter-at/` (read it, never change it; `git -C psalter-at log` and `git -C psalter-at show` give the history and why).

For each item:
- **A setting (new, or changed):** find what it does there: its type in `psalter-at/lib/psalter-book/types.ts`, its use in the renderer, its control in the interface. If it means something for a booklet of one office, build it: the option in the Page menu (`lib/office-settings.ts`, `components/PageMenu.tsx`) or in Settings (`lib/user-preferences.ts`, `components/ChantSettings.tsx`, `components/SettingsMenu.tsx`), and its effect both on the screen and in the PDF (`lib/latex/renderer.ts`, which hands the office to the book's own `lib/latex/book-renderer.ts`: most often the setting only has to be passed on in `bookSettings`). Its default must leave what people get today exactly as it is, and settings already saved in someone's browser must still load. If it belongs only to a whole book, build nothing.
- Then run `npm run -s psalter:settings -- --accept` and write its `here` in `lib/psalter-settings-map.json`: where it is found («Page menu: Margins»), or «Not here: » and the reason.
- **"changed there, to carry over by hand":** bring the same change into our copy of that function, so the two are alike again. `LiturgicalBlockView` (how englishPsalter's web page looks) is carried by `components/BookView.tsx` and the end of `app/globals.css`, and `GabcScorePreview` by `components/GabcRenderer.tsx`: bring over what changes the look of the page, then put the new code the list gives into the `carried from englishPsalter` comment.
- **"gone from englishPsalter":** for a setting, run `--accept`, and leave our own option working. For a file, take it off `scripts/psalter-shared.txt` if it is listed there; our copy stays.

Rules:
- Do what the list asks and nothing else. No new packages.
- Never edit files that are copied from englishPsalter (named in `psalter-at/scripts/office-designer-shared.txt` and `scripts/psalter-shared.txt`), nor `scripts/`, except that one list.
- Labels are plain words a priest would understand, in the manner of those beside them.
- Add tests beside those in `lib/office-options.test.ts` for what you build. Never weaken or remove a test.
- Typeset what you built and look at it: `npm run -s pdf:sample -- '{"yourSetting":"value"}'` writes `build-cache/sample-1.png` and on, which you can read.
- You may run only the commands named here, `git log/show/diff/status`, `grep`, `ls` and `npx eslint`, one at a time (no `cd`, pipes or scripts); read and change files with your file tools.
- Finish with `npm run -s test:unit` and `npx tsc --noEmit` clean. One test fails already and is not yours: «a day with no Gospel antiphon of its own is offered its common's».
- Do not commit, push or release: what you leave in the folder is checked and released by a script.

End with two or three plain sentences, no headings or lists, saying what was added, where to find it, and anything a person should know.
