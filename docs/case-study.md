# Memory Palace: from drawing the subject to standing in a room

*A case study, 17 December 2026. Written with Claude (AI-assisted). The code was written by Claude Code under Abdou Ghanim's direction. The calls on what failed and the decision to rebuild on World Labs Atlas are his. The place-first design (your own room, memories pinned along a walk, spaced recall) was proposed by Claude, and he approved it.*

## The question

The method of loci is old and well tested: put each thing you need to remember at a spot in a place you know, walk the place in your head, and read the things back. The question was whether software could make that easy for anything a person needs to learn, a list of nerves or a page of notes, and whether it would hold up.

Memory Palace started in January 2026 as a 3D app built on Replit: four styles of room (mansion, museum, garden, library) with a set of objects you could hang facts on. It looked like a memory palace but it did not work like one. It showed you facts and never asked for them back. Every room used the same eight objects, so the rooms blurred together, and distinct places are what the method runs on.

## First try: draw the subject itself

The first idea was bigger: type any topic and walk through it. Kidneys become a building you walk through, and a nerve signal becomes a trip from the spine to the finger. Claude (Opus 5.5, through the Claude API) wrote each world as structured parts, zones and trips, and the app drew it.

To keep this honest it was tested the hard way:

- An agent that had not built anything wrote 20 topics, unseen until the run, in English and Arabic.
- Four other agents judged the results against rules written before the topics were opened: is it correct, and is it worth looking at?
- The bar, agreed beforehand, was 16 of 20.

| | First test | Second test |
| --- | --- | --- |
| Correct | 17 of 20 | 19 of 20 |
| Worth looking at | 10 of 20 | 4 of 20 |
| Pass (both) | 9 of 20 | 4 of 20 |
| Cost of the run | $5.66 | $5.78 |

The facts held up. The pictures did not. In the second test every trip was also photographed and judged on its own, which is stricter, and the pass count fell. The causes were counted: a bug that left shared steps unlit (about 9 topics), inside views that always looked like a tunnel whether the place was a heart, a kiln or a committee room (about 8), and parts floating or pipes running through the wrong room (about 6).

![Two worlds from the second test: kidneys as a cabinet of pipes, and the inside of a nerve as a tunnel](case-study/0-before.jpg)

The bug was fixed (31 unlit steps to 0, checked by a script over all 20 worlds). The tunnels were not: boxes joined by tubes is what this drawing method makes, whatever the subject. Abdou's verdict was that everything was a pipe, and that it was unusable and too expensive. The numbers agreed with him.

## The turn: the place is the palace

The method asks for a place you can walk. A room you already know works, and one study found that a virtual place learned in a few minutes worked as well (Legge et al., 2012).

So the app stopped drawing subjects and started using real rooms. World Labs' Atlas makes a Gaussian splat, a photoreal 3D scene, from ordinary photos of a room, and their open-source Spark library draws it in the browser. Abdou made the call to rebuild Memory Palace around Atlas.

## What it does now

1. **Put in what you need to learn.** Paste notes, and Claude splits them into memories (or plain rules do, if the AI is unavailable).
2. **Pin each one to a spot.** Tap the sofa, the balcony doors, the plant. Claude writes a picture for each spot that ties the thing to the place.
3. **Walk it once** with the pictures showing.
4. **Recall it.** The same walk with the pins blank. Type or say what was there. The app checks it and you mark how it went.
5. **Come back when it is due.** Misses come back sooner. An exam date caps the gaps.

![The home screen over the sunny flat](case-study/1-home.jpg)
![Walking: stop 9 of the twelve cranial nerves, at the monstera](case-study/2-walk.jpg)
![Recall: the pin is blank and the app asks what is at the French press](case-study/3-recall-ask.jpg)
![The answer checked, with the four marks](case-study/4-recall-check.jpg)

The starter palace is the twelve cranial nerves. Its facts were compared with OpenStax *Anatomy & Physiology* 2e, section 13.4.

<img src="case-study/5-phone-walk.jpg" alt="The walk on a phone" width="320">

## What the research supports, and what it does not

The app links its sources on a "Why this works" sheet. Each link was checked against Crossref, and two wrong ones were fixed. Each claim was checked against the paper's abstract.

- The method helps, with a medium effect across 13 trials, though most had a high risk of bias (Twomey & Kroneisen, 2021).
- After six weeks of practice, beginners' brain connections shifted toward memory champions', and the closer they came, the better they remembered up to four months later (Dresler et al., 2017).
- Recalling beats rereading after a delay (Roediger & Karpicke, 2006). That is why the pins go blank.
- Spaced sessions beat one long one, and the best gap grows with how long you need to remember (Cepeda et al., 2006 and 2008).

The limit is stated too. A large review rated imagery for learning long texts as low value and self-testing and spacing as high (Dunlosky et al., 2013). So recall and spacing do the work here, and the place holds it together. It helps you recall facts in order. It does not replace understanding them. This app has not been tested in a study of its own.

## How it is protected

- Palaces live in the browser and are copied to the server, as a guest until you pick a name and password. Thirty palaces each. Another visitor cannot read or overwrite yours (tested).
- Rooms cost real money at World Labs: $0.50 for a draft at published prices, plus a step with no published price, and $5 for a full room. The owner can make three a day from up to 64 photos, and everybody can walk them. A visitor can make one draft room a day from one photo, and the whole site three; each visitor's room is theirs alone.
- Before a visitor's photo goes to World Labs, Claude looks at it and turns down anything sexual, violent or hateful, portraits, and things that are not places. An unclear answer counts as a no. Whether someone may send a photo, and has a room left today, is settled before the photo is read. If World Labs refuses the job, the visitor gets the room back.
- Tested on 18 December against a stand-in for World Labs, so no credit was spent: a picture of a document was turned down and a room photo accepted; the room went through to ready; another visitor could neither open it nor load its file; the maker's second room that day was refused; a refusal at World Labs gave the room back; and the fourth room of the day across the site was refused.
- Each visitor has daily allowances, and a burst limit of 90 changes a minute on top. Flooded on 18 December with 450 saves at once from one address, the server took 89 and refused the rest, so nobody can use up a day's allowance in a second, and a neighbour on another address saved normally throughout.

## What is not done

- **No room has been made from Abdou's own photos yet.** The steps were tried by hand on 18 December from a single picture: Atlas placed it, imagined eleven views around it and built a draft room in a few minutes, $0.50 for the room plus a step with no published price. The front of the room was sharp; behind the viewer it was softer and invented. That run showed what the app now does: one photo is enough, Atlas's rooms come the right way up, and you arrive where the photo was taken, at eye height.
- **The default room is AI-made, not a real place.** After many rejected attempts (a Halawa House courtyard, modern versions of it, painted and photographic), Abdou directed a picture of a sunny flat in an old European building, made with OpenAI's image model. Atlas built the room from that one picture on 18 December for $0.50, and the twelve-nerves example was re-pinned to things in it: the French press, the TV, the balcony doors. The $0.50 draft smeared up close, so on 19 December it was rebuilt at full quality from the same twelve views (about $5 at published prices). The pins stayed where they were. The full room has 2 million splats; the least visible 600,000 were dropped so the file fits Cloudflare's 25 MB limit, at 21 MB. It is sharp toward the balcony; the wall behind you is still Atlas's invention, but it holds together now. The app credits it as a room from an AI-generated picture.
- **No visitor room has been made at World Labs itself yet.** The visitor's path was tested against a stand-in; the first real one will show what the unpriced step costs.
- **Nobody but us has used it.** The checks so far are type checks, a production build, the whole loop in a browser on desktop and phone, and the server's refusals.
- The 3D part is about 1 MB of code (compressed) and an 8 MB room, loaded after the page. On a slow phone that wait is real.
- The cost of the two Claude calls per palace has not been measured.

## What this taught

The first idea failed a test it was given a fair chance to pass, and the test said why. The facts were right 19 times in 20. The drawing was wrong in a way no amount of fixing would change. Checking against topics nobody had seen, with judges and a bar fixed in advance, made that plain early and cheaply: two runs, under $12. The turn that followed came from going back to what the method needs, a place, and asking for nothing more than that.
