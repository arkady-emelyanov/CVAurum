# Changelog

Changes made in this fork of [CVAurum](https://github.com/akhil-dara/cvaurum). It starts from upstream 3.0.0 (commit `1bd4c75`); for anything earlier, see the upstream repository.

## Unreleased

### Added

- **Layered CVs.** Tune any number of CVs from one base CV. A tuned CV stores only what it changes (reworded fields, entries left out, entries of its own, its own order) and reads the rest from the base, so a correction there reaches every CV that has not reworded that field.
- **CV bar** in the editor: switch between the base and its tuned CVs. Each tuned CV has its own name and colour; the colour never prints.
- **Layers panel:** an eye for each entry to leave it out or bring it back, the wording changes against the base, and **Back to base** and **Send to base** for each field.
- **Tuned switch** on each reworded block: show this CV's wording or the base's, without losing either. What shows is what exports.
- **Marks on the page:** a dot in the margin beside anything that differs from the base, which becomes the switch on hover. Marks never appear in Preview or in an export.
- **My changes:** switch the whole layer off for a moment to see the base underneath. This is a view only and does not affect exports.
- **Compare all:** every entry against every CV, with a word-by-word diff and a filter for entries that differ.
- **Edit as text:** a popup with one block as plain Markdown, where paragraphs are the role summary and `-` lines are achievements. Skills open together, one line for each group. **Copy for chatbot** adds instructions and the saved job description, and a pasted reply is read back into the fields. Titles, companies and dates are not part of the text.
- **Extra line under the summary** (for example "Green card holder"), aligned left, center or right. It is included in the PDF, Word, plain text and JSON exports.
- Rename a CV directly in the resume list, in Compare all or in the Layers panel.

### Changed

- The resume list groups a base with the CVs tuned from it.
- The title field in the editor has a visible border, so it reads as something that can be edited.
- Deleting an entry in a tuned CV leaves it out of that CV only; the base keeps it.
- Deleting a base CV keeps the full text of the CVs tuned from it.
- Backups keep the link between a base and its tuned CVs. A share link carries only the CV being shared, never its base or the entries it leaves out.

### Known limits

- Overrides work per field: rewording one bullet makes that entry's whole bullet list the CV's own.
- Template and design are copied when a CV is tuned and are separate from then on.
- **Send to base** clears the undo history of the open CV.
- An existing standalone CV cannot be attached to a base yet.
