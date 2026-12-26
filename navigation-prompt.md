# Prompt: create the session zip

Attach the documents (PDF, Word, PowerPoint or others) and the audio or video file, then send the prompt below.
The AI converts every document that is not a PDF into a PDF.
If the model cannot listen to audio or video, attach a transcript with timestamps instead.
The AI answers with one zip file. Upload that zip to Context Highlighter as it is.
If your AI cannot make files, it gives the navigation table as text instead: paste that into the session.

---

You are given one recording (audio or video) and one or more documents.

First, turn every document that is not already a PDF into a PDF: Word (`.docx`, `.doc`), PowerPoint (`.pptx`, `.ppt`), Excel, text, Markdown, HTML, images and any other format.
- Keep the file name and change only the ending: `Lecture notes.docx` becomes `Lecture notes.pdf`.
- Keep all the text, in the same order, as real selectable text. Do not turn pages into pictures. For an image or a scan, run text recognition so the PDF has selectable text.
- One slide becomes one page. Keep speaker notes out.
- If a document cannot be converted, leave it out and say which one in one sentence.
From here on, "the PDFs" means the PDFs you were given plus the ones you made, and you work only from them: page numbers and quotes must come from the converted PDF, not from the original file.

Create a file named `navigation.md` that says which passage of which PDF to show and highlight at each moment of the recording.
Then deliver one zip file that holds `navigation.md` together with the files you were given.

Steps:

1. Go through the recording from start to end and split it into segments. Start a new segment each time the speaker moves on to something that is covered by a different passage in the PDFs.
2. For each segment, look in every PDF, one after the other. In each PDF, find the one passage that best covers what is being said. Match on meaning, not only on exact words.
3. Write one table row for each PDF that has such a passage. All rows of one segment have exactly the same `time`, so the documents are shown side by side. With two PDFs that both cover the segment, that is two rows. Leave a PDF out of a segment only when it really has nothing on that point.

`navigation.md` has exactly this format and nothing else:

```
# Navigation

| time | pdf | page | quote | topic | section |
|---|---|---|---|---|---|
| 00:00 | databases.pdf | 1 | A database is an organized collection of data. | Introduction | Basics |
| 01:25 | databases.pdf | 4 | Structured databases store data in tables with fixed columns. | Structured databases | Basics |
| 01:25 | lecture-notes.pdf | 2 | A relational table has a fixed set of typed columns. | Structured databases | Basics |
| 03:40 | nosql-guide.pdf | 2 | A document store keeps each record as a self-contained document. | Document stores | NoSQL |
```

Rules:

- `time` is when the segment starts, as `mm:ss` (or `h:mm:ss` after one hour). Each row lasts until the next row starts.
- The first row starts at `00:00`. Rows are in time order.
- `pdf` is the exact file name of the PDF, including `.pdf`.
- `page` is the page number counted from the first page of the file as 1, not the number printed on the page.
- `quote` is the passage to highlight: 1 to 3 sentences copied word for word from that page of the PDF (read it from the PDF itself after converting, so it matches exactly), in the same order and the same language as the PDF. Do not paraphrase, shorten with "...", translate or fix spelling. The quote must be continuous text from one page.
- When the speaker is explaining a picture (a figure, diagram, chart, photo or screenshot), quote the text that sits directly under or above that picture: its caption, or its title if it has no caption. The picture is then shown in focus together with that text. Do this only while the picture itself is being explained.
- If the passage contains the `|` character, end the quote before it. Never put `|` inside a cell.
- `topic` is a short label of 2 to 6 words.
- `section` is the larger part of the talk this row belongs to, 1 to 4 words (for example the chapter or main heading). Rows of the same section must have exactly the same `section` text. Aim for about 5 to 12 sections in the whole recording. All rows of a section are shown in one colour. Rows with the same `time` must have the same `section`.
- Never write two rows with the same `time` for the same PDF: one passage per PDF per segment.
- Check before you finish: go through the segments again and, for each one that has a row for only some of the PDFs, search the other PDFs once more for a matching passage.
- If a part of the recording matches nothing in the PDFs, do not add a row for it: the previous passage stays on screen.
- Do not make segments shorter than about 15 seconds unless the speaker clearly moves to a different passage.
- Do not guess. Use only text that exists in the PDFs you were given.

Deliverable:

- One zip file, named after the subject of the recording (for example `week-02-databases.zip`).
- In the zip, with no extra files:
  - `navigation.md`: exactly one, at the top level.
  - `pdfs/`: every PDF you were given, unchanged and with its original file name, and every PDF you made from another document. Do not include the original Word, PowerPoint or other files. The `pdf` column must match the names in this folder exactly.
  - `recording/`: the audio or video file you were given, unchanged. If you cannot include it (too large, or you only received a transcript), leave this folder out and say so in one sentence.
- Do not include the same file twice, and do not rename, convert or compress the recording or the PDFs you were given in any other way.
- Give the zip as a file to download. If you cannot create files, output only the contents of `navigation.md` instead.
