# StemPal launch film, v1

66 s, 1920x1080, 60 fps, 120 BPM (a beat is 30 frames, a bar is 2 s).

**Goal:** a student or teacher understands in one minute that this tutor asks instead of telling, and that the teacher sees where the class is stuck.

**Look:** chalkboard green `#10392c`, paper `#f4f6f5`, ink `#0f2319`, one highlighter yellow `#ffd83d`. One font, Schibsted Grotesk; maths in KaTeX. The yellow marks the question, and nothing else, except the wipe it becomes at 3.4 s and the teacher's top topic, as in the app.

**Motion:** titles land word by word as they are spoken, then stay still. Cuts fall on beats. The highlighter follows the voice. No glow, particles, gradients or floating loops.

| Time | What happens |
| --- | --- |
| 0-2 | The answer is pasted in: "Anyone can copy the answer." |
| 2-4 | A new integral, and nothing after "=". The empty space becomes the highlighter and fills the frame |
| 4-9 | The real app. Meera types her question as she says it |
| 9-12 | Her words become the first message. "StemPal won't tell you. It asks." |
| 12-29.5 | Three questions, three answers, all hers |
| 30-34 | The song's strongest hit: the opening board again, "You found it yourself." |
| 34-38 | The integral she could not start: "So the next one is yours too." |
| 38-42 | Her notebook page shrinks into the app's attachment |
| 42-46 | 71 questions sort themselves into the teacher's chart |
| 46-53.5 | The teacher's dashboard, the questions behind the top topic, the materials |
| 53.5-56 | Meera finds the sheet. The camera goes into the logo |
| 56-66 | The question mark is drawn, the name, the tagline. Its dot lands on the last note, 63.5 s |

## What is real

- Screens are the app's own HTML and CSS, saved from the running demo by `tools/capture.mjs`, so they stay sharp at any zoom.
- The people, questions and numbers are the demo's sample data. Socrates' replies in the film are written by hand, not by the live model.
- The notebook page is drawn (`tools/page.html`).

## Licences

- Music needs this credit wherever the film is posted, with a note that it was shortened: "Digital Lemonade" Kevin MacLeod (incompetech.com), Licensed under Creative Commons: By Attribution 4.0 License, http://creativecommons.org/licenses/by/4.0/
- Voices: ElevenLabs, Kiran (narrator, take 2) and Tara (Meera, take 1), model Eleven v4, made 2026-12-28 on the account signed in to Chrome. If that is the Free plan, they are for non-commercial use only: make them again on a paid plan before promoting with the film. Every line and its timing is in `film/cues.json`.
- Clicks, keys and pops: Pixabay sounds bundled with HyperFrames. The highlighter sound is made in `tools/mix.py`.

## Rebuild

1. In the app: `npm run demo` and `npm run build`. Then `PW=<folder with playwright-core> node tools/capture.mjs`
2. `node tools/build.mjs`, `node tools/measure.mjs`, `node tools/build.mjs`
3. `python tools/mix.py <ffmpeg> <HyperFrames sfx folder> <mix.wav>`
4. `hyperframes render --fps 60 --quality high --output renders/stempal-launch-vN.mp4`. A change is a new version file.
