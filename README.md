# Graph by Ear

**Practise reading line graphs by sound and keyboard, for learners who cannot see the picture.**

A learner wants to answer "Between which two days did the plant grow the most?", but the graph on the worksheet is a picture, and a picture is silent to a screen reader. Graph by Ear turns the graph into something the learner can walk along: each point is spoken ("Day 5: height 5.5 centimetres. Up 2.5 centimetres from Day 4.") and played as a note, higher value, higher note, left ear to right ear.

Built for AccessED Hacks (2026).

## What it does

- **Five practice graphs** with one question each: a bus that stops, a bean plant that grows, a temperature that drops below zero, a straight line crossing the y-axis, a ball thrown upwards. All data is made up for practice.
- **Point slider**: a standard range control. Left/Right arrows move one point, Home/End jump to the ends. Screen readers read each point because the slider's `aria-valuetext` carries the full sentence.
- **Sound**: one note per point (220 to 880 Hz, two octaves), panned from left to right. Values below zero use a buzzier timbre. "Play the whole line", "Play from this point", Stop (or Escape).
- **Alternatives**: the same numbers as a data table; an axis summary that describes the frame of the graph but never its answer; optional built-in speech for learners who do not use a screen reader.
- **Feedback that teaches**: a wrong answer gets a listening hint first, the answer and explanation only after the second try.
- **Teacher maker**: type or paste the numbers from a printed graph and get a share link. The whole graph lives in the link after `#`, so nothing is uploaded and no account exists.

## Run it

No build step and no runtime dependencies. Open `index.html` in a browser, or serve the folder:

```
npm run serve        # http://127.0.0.1:5178/
```

Any static host works (GitHub Pages, Vercel, Netlify). On a hosted copy a small service worker caches the six files, so after one visit the tool works with no connection.

## Tests

```
npm install          # dev tools only: axe-core, playwright-core
npm test             # 13 unit tests (parsing, wording, pitch, share links, answer data)
npm run serve        # in another terminal
npm run check        # headless Chromium: axe-core on 7 screen states + keyboard-only task walk
node scripts/contrast.js   # contrast of every colour pair, light and dark
```

`npm run check` uses a Playwright Chromium build; pass its path as the third argument if it is not in the default location.

## Accessibility testing: what was checked, and what was not

Checked (automated, see `scripts/a11y-check.mjs`):

- axe-core 4.10 with WCAG 2.0/2.1/2.2 A and AA rules plus best practices: 0 violations on the start screen, after an answer, with the table and settings open, the teacher form with errors, a shared teacher graph, dark mode, and a 320 px phone screen.
- The whole core task with the keyboard only: skip link, slider, play, Escape, choosing and checking an answer, next graph. Every focused control shows a 3 px focus ring.
- No sideways scrolling at 320 px wide, or with text at 200%.
- Offline reload after one visit.
- Colour contrast of all text pairs at least 4.5:1, control borders, graph line and cursor at least 3:1, in light and dark themes. Windows high-contrast (forced colours) styles for the graph.

Not yet checked: a session with a blind or low-vision learner, and manual runs with NVDA, JAWS, VoiceOver and TalkBack. The slider is a native control, which these screen readers support, but this has not been confirmed by hand. Pitch is a help, not a measurement: small differences (for example 0.2 units on a 10-unit axis) are hard to hear, so the spoken numbers stay the source of truth.

## Limits

- Line graphs with one series only, up to 60 points. No bar charts, scatter plots or several lines yet.
- English interface only (teacher graphs can use any language).
- Practice questions are multiple choice; a teacher graph shows an open question without automatic checking.

## Credits

- No runtime libraries, fonts or images: plain HTML, CSS and JavaScript (Web Audio API, Speech Synthesis API).
- Dev tools: [axe-core](https://github.com/dequelabs/axe-core) (MPL-2.0) and [playwright-core](https://github.com/microsoft/playwright) (Apache-2.0) for testing.
- AI assistance: code, tests and text were written with help from Claude (Anthropic) as a coding assistant.
- Graph sonification is not a new idea; several graphing calculators and chart libraries offer it. This project focuses on a small, offline practice set plus a no-account way for teachers to turn a printed graph into one that can be heard.

## License

MIT
