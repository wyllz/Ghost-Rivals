# Showcase Talk: "Would You Open Next to a Rival?"

**Slot:** 9:00 in total. About **4:30 of talking**, then **4:30 for the audience** to play with the page and ask
questions. The rubric needs at least 4:00 of audience time, so the talking part has to stay under 5:00.
**Speakers:** Chu (pitch and the hand-off to the audience), Samuel (the first plot), William (the twist and the
takeaway, and he drives the laptop the whole time). Swap names freely, but keep one driver so hand-offs are smooth.

> **Use this for rehearsing only.** The rubric takes off a point if anyone reads from a script, and that includes
> notes, phones, and cue cards. Practice each part until the one-line cue for it (in the
> [rehearsal cue sheet](#rehearsal-cue-sheet) at the bottom) is enough, then present with nothing in your hands. The
> page helps: every plaza's title (And… / But… / Therefore…) is a cue for what comes next.

---

## Timing

| Time | Part | Who | What the rubric checks |
|---|---|---|---|
| 0:00 – 1:05 | Pitch | Chu | What it's about, why Yelp, why the audience should care |
| 1:05 – 3:05 | First plot (Plaza 1) | Samuel | What it shows, marks and channels, takeaway tied to the story |
| 3:05 – 4:15 | The twist and the takeaway | William | (keeps the story moving; not graded on its own) |
| 4:15 – 4:30 | Invite the audience | Chu | Starts the audience time |
| 4:30 – 9:00 | Audience plays and asks | Everyone | At least 4:00; the page works; answers are thoughtful |

Have someone in the audience (or a phone on the table) show you **4:30** and **8:30**. If you hit 4:30 before the
invite, cut straight to it.

---

## Before you start (2 minutes of setup)

- [ ] Open https://wyllz.github.io/Final-Project-DSC106/ and **reload** so the page starts at the top with a blank
      whiteboard and a fresh lease game.
- [ ] Browser in full screen, bookmarks bar hidden, page zoom 110–125% so the back row can read the chart. Don't go
      higher: once the page is narrower than about 860 px it switches to its tablet layout, with the path squeezed to
      the left.
- [ ] Find the **trail card** at the right edge: a strip of round icons, one per stop. Hover an icon to see the stop's
      name; click it to jump there. You'll use the key (Plaza 4) and the chef's hat (the end).
- [ ] Close other tabs and turn off notifications.
- [ ] Check the projector shows the whole page width.
- [ ] Backup: the page loads D3 and fonts from the internet. If the Wi-Fi dies, play your demo video from a local file
      and talk over it.

---

## The talk

### 0:00 – 1:05 · Pitch (Chu)

**On screen:** The trailhead of a cut-paper town: the title, your three names, and the chef at the start of the
cobblestone path, asking "Pick what I'm cooking" in a speech bubble.

> **Say:** "Quick show of hands. You've saved for years to open your own restaurant. You find the perfect location,
> and right next door is a place serving the same food. Who would still sign the lease?"
>
> *[Pause. Count the hands out loud: "A few of you."]*
>
> "Most people wouldn't. Everyone 'knows' a competitor next door is bad for business, yet same-cuisine restaurants
> cluster together everywhere. So who's right?
>
> We're Chu, Samuel and William, and we tested that common wisdom with the Yelp Open Dataset. We chose Yelp because it
> has what we needed: where each restaurant is, what it serves, whether it's still open, and review dates that tell
> us roughly when it was open.
>
> Why care? Of the 13,189 independent restaurants open in 2016, about 3,700 had closed by 2022, and location is the
> one choice an owner can't undo. And for anyone who works with data, there's a trap in here you'll meet again.
>
> Our chef is opening a restaurant and has to decide where. We'll cook pizza today." *[William clicks **Pizza**. The
> chef's sign now says PIZZA.]* "Samuel?"

### 1:05 – 3:05 · First plot: Plaza 1, "And…" (Samuel)

**Do:** William scrolls; the chef walks down the cobblestone path to the whiteboard (the paper signpost beside the
path reads "Plaza 1, Your guess"). Click **Full screen**, then **How to read this**. Green numbered badges appear on
the chart with a key underneath.

> **Say:** "The chef's first stop is this whiteboard.
>
> It shows every independent restaurant, meaning fewer than five locations, that was open on January 1st, 2016, and
> whether it was still open in 2022.
>
> Two channels. The x position is how many same-cuisine restaurants were *listed* within 200 meters: zero, one, two,
> or three or more. The y position is the share of each group still open. The axis starts at 40%, not zero, so we'll
> always read you the actual percentages.
>
> The marks: each dot is one group, and the n under each label is its size, from about 8,000 restaurants with no
> rival to about a thousand with two.
>
> The first dot is given: 77% of restaurants with no rival survived. You guess the rest. Does survival drop a little,
> or a lot?"
>
> *[Take one shout from the room. William draws that guess in one drag, left to right.]*
>
> *[Click **Show me the data**. The orange line draws in and the key grows to seven items.]*
>
> "The orange line is the real data. The faint bars are 95% intervals. They're short because the groups are big.
> Color separates the data, in orange, from our guess, in black. And the bracket sums it up: survival drops from 77%
> with no rival to 64% with any rival.
>
> So the takeaway: the common wisdom holds. Rivals look deadly. That's the 'And' in our And, But, Therefore story.
> But hold on to one word, highlighted on the x-axis: *listed*." *[Point at the yellow highlight.]* "William?"

Behind the full-screen view, the chef's bubble now says "Ouch. Rivals really do look deadly…" and its sign shows
your guess (for example, "guess 66%"). The chef carries that guess to the end of the street.

**Check that you named:** two channels (x position, y position) plus color, four marks (dot, line, faint bar,
bracket), the 40% axis, the 77% → 64% takeaway, and the link to the story ("listed"). That's the Excellent column.

### 3:05 – 4:15 · The twist and the takeaway (William)

**Do:** Close full screen. Keep scrolling: night falls over the ghost street, and the shop windows light up one by one
as the chef walks past. Paper ghosts rise on threads above each storefront, each labeled with its name and years.
Hover one ghost to show when it closed. Two of the four storefronts go dark with a FOR LEASE sign: those closed too.

> **Say:** "Night falls, and the windows light up. These are real storefronts from the data, and the paper ghosts above
> them are restaurants that closed years ago, but Yelp still lists them.
>
> That's the 'But'." *[Scroll to Plaza 2. Click **Next** once.]* "Here, three pho shops opened one after another at one
> address. They were never open together, yet the raw count calls them rivals.
>
> 'Therefore': at Plaza 3 we count only rivals open on January 1st, 2016." *[Click **Remove the ghosts**.]* "44% of
> the 'rivals' were ghosts. Without them, it's 69% with a rival versus 73% without,"
> *[drag the distance slider to 50 m, then back to 200 m; dawn breaks over the town once the ghosts are gone]* "and the
> gap shrinks at every distance.
>
> So what does matter? At Plaza 4 you pick between real storefronts, each showing who already failed there. You'll
> play it soon." *[On the trail card, click the last icon, the chef's hat, to jump to the end. The sun is back, and
> the chef stops at its own shop, CHEF'S PIZZA, on main street. Its plaque reads "Pick an address in Plaza 4" until
> someone plays the lease game.]*
>
> "Our answer: with a real rival nearby, 69% survived, versus 73% without. At an address where a restaurant already
> failed, 50% survived, versus 62% at a fresh one. That's the longer line. Pick the address, not the neighbors."

### 4:15 – 4:30 · Invite the audience (Chu)

**Do:** William exits the browser's full screen so the address bar shows the link.

> **Say:** "That's our walk. Now it's your turn: the link is up in the address bar. Try the lease game: see if you can
> beat 62%, then pick where our chef opens. Or draw your own guess on the whiteboard. We're happy to take questions
> too."

---

## 4:30 – 9:00 · Audience time (everyone)

**Who does what**
- **William** keeps driving. Click the key icon (**Plaza 4**) on the trail card and hand the mouse to a volunteer, or
  run it as a vote: "Hands up for the left storefront… now the right." Then click **Lease this one** and reveal.
- After round 4, click **Your turn →**: the room picks where the chef opens (**Open here**). Then click the chef's hat
  on the trail card. The chef's shop now has an OPEN sign and the address on its plaque, and the chef says "We're
  open!" It's a good payoff for whoever picked.
- **Chu and Samuel** take questions. Each of you should answer at least one.
- To reset for the next person, reload the page (it starts back at the top), press **Start over** on the whiteboard,
  or press **Play again** on the lease scorecard.
- Anyone on a phone won't see the trail card (it's hidden on small screens). They just scroll.

**If the room is quiet,** start it yourselves:
- "Want to guess which of these two storefronts is still open?" (the Plaza 4 vote above)
- "Anyone want to draw their own guess? Most people draw it lower than the real data."
- "Ask us how we figured out when a restaurant was open; that was the hardest part."

**At 8:30,** wrap up: "Thanks for walking with us. Pick the address, not the neighbors."

### Likely questions and what to say

Know the answer in your own words; don't memorize these.

| Question | Answer |
|---|---|
| **Does a failed tenant *cause* the next one to fail?** | No, these are correlations. A bad address (little foot traffic, high rent, a bad landlord) could explain both failures. Our point is that it's a warning sign worth checking before you sign. |
| **How do you know when a restaurant was open?** | Yelp only says whether a place is open today. We used each restaurant's first and last review dates as its open window, and counted a rival only if that window covered Jan 1, 2016. That matching was the hardest part. |
| **Why does 3+ rivals survive better than 2?** (63% vs. 59% in the raw count) | Busy restaurant blocks also bring more customers. The intervals for those two groups overlap, so we don't read much into it. |
| **Why does the blue line start lower than the orange one?** | When ghosts are removed, 1,538 restaurants whose only nearby "rivals" were ghosts move into the no-rival group, and only 53% of them survived. Being surrounded by closed restaurants is its own warning sign. |
| **Why 200 meters?** | About two city blocks. The slider on Plaza 3 shows the rest: within 50 m it's 64% with a rival vs. 72% without; at 1.6 km it's 71% vs. 73%, close enough that there may be no difference at all. |
| **What counts as a rival? Why only independents?** | A rival has the same main cuisine. Independent means fewer than 5 locations in the data. Chains survive for other reasons, like corporate money, so we left them out. |
| **Is Yelp representative?** | Only partly. The open dataset covers a set of cities Yelp chose, and only restaurants that got reviews. |
| **Is the lease game rigged?** | Every storefront is real. We pair one that's still open with one that closed so each round has an answer. Picking the address with fewer past failures wins about 57–68% of the time: a real edge, not a sure thing. |
| **How did you build it?** | D3 and plain JavaScript. A Python pipeline turns the Yelp data into one 100 KB JSON file. The paper town is SVG too: D3 lays out the path, buildings and trees around the page, with a seeded random generator so it's the same town on every visit. The sky follows your scroll: night falls at the ghost street, and dawn breaks once you remove the ghosts. |
| **What would you do next?** | Add rent and foot-traffic data to separate a bad address from bad luck, and look at survival over time instead of one snapshot in 2022. |

---

## If the timing slips

- **Running long:** skip Plaza 2 (just say the pho line while scrolling past) and skip the slider. Never cut the
  first-plot encoding or the audience time.
- **Running short:** play one lease round together before the invite: "Hands up, left or right?"

---

## Rehearsal cue sheet

Practice until these are all you need, then leave them behind.

- **Chu:** hands up → "most people wouldn't" → same-cuisine places cluster → "we're Chu, Samuel and William" → why
  Yelp (where, what, open?, review dates) → 3,700 closed, location can't be undone → a data trap → our chef has to
  pick where → pizza → "Samuel?"
- **Samuel:** chef's first stop, the whiteboard → 2016 → 2022, independents → *How to read this* → x position = rivals *listed* within 200 m
  → y position = share still open, axis starts at 40% → dots and n → first dot 77% → crowd guess, draw → *Show me
  the data* → orange line, faint bars, color, bracket → 77% → 64% → "And" → the word *listed* →
  "William?"
- **William:** night falls, windows light up → paper ghosts = closed but still listed → pho shops at one address
  ("But") → *Remove the ghosts*: 44% ghosts, now 73% → 69%, slider ("Therefore") → Plaza 4, play it soon → chef's hat
  on the trail card → end: 73% → 69% vs. 62% → 50%, pick the address
- **Chu:** your turn → link in the address bar → beat 62%, pick where the chef opens, or draw a guess → questions
