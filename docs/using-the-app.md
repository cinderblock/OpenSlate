# Using the OpenSlate app

The OpenSlate web app (<https://openslate.us>) and desktop app are built for voters first. Most visitors arrive to plan their ballot, so voting tools sit up front, and publishing tools live behind a quiet **Publish** link.

Everything you mark, write, or sign stays in your browser or desktop app. There is no account to create.

## First-time setup

Your first visit opens setup right on **My ballot**, with the next election already selected:

1. **Where do you vote?** Pick your area so OpenSlate shows the races on your ballot.
2. **Whose endorsements do you trust?** Choose organizations and people from the public catalog.
3. **Open your ballot.** Your ballot appears right away while the slates you picked and the official candidate lists finish downloading in the background.

A progress banner stays visible until the background download finishes. If you close or reload the tab partway through, your next visit picks up where it left off.

A folded **What is OpenSlate?** section explains that the app is alpha software written by AI with human oversight, needs no account, is open source, and can be self-hosted. Clicking the **Alpha** badge beside the app name opens that same warning. On `openslate.us`, the warning starts open on every page until you dismiss it; self-hosted copies keep it tucked inside the badge.

You can run setup again anytime from **Sources → Add endorsements**.

### Catalog privacy during setup

Setup reads only the catalog's index first, because each entry lists where its races are. By default, the app then downloads only the endorsement lists you picked, plus the official ballot lists.

Tick **Download all** if you prefer to fetch every organization's list in a single request. That prevents the catalog host from seeing which organizations you chose; the ones you didn't pick stay unfollowed for comparison. With an older catalog that doesn't list races in its index, setup reads every slate first behind a progress bar.

## Finding where you vote

You can set your voting area in several ways:

- **Pick on a map or use your device's location.** Both run on your device against district boundary files shipped with the app (all 56 US states, the District of Columbia, and territories). The app checks `us.topo.json` to find your state first, and downloads only that state's boundary file when you open its map.
- **Type your address.** You choose which lookup service to use: the US Census Bureau (relayed through OpenSlate, which keeps nothing; works in any state, DC, or territory), OpenStreetMap (straight from your browser), or the Google Civic Information API.
- **Choose manually.** Pick your state, city, and district numbers from lists, including numbered districts, lettered districts (such as Minnesota's 35A), and named districts (such as Massachusetts' Third Middlesex).

Each address lookup service asks before its first use and can be turned off in **Settings**. For Google Civic Information, you can either enter your own API key (**Settings → Your Google API key**) so your address goes only to Google, or use OpenSlate's relay, which queries Google with the project's key and keeps nothing. The **Elections** page lists Google's elections the same way.

The map draws district lines over street or satellite imagery from the US Geological Survey (USGS). Loading map tiles tells USGS roughly where you are looking, so the map notes this and lets you turn the background layer off.

### How districts and local races are matched

- **Every state:** Address and map lookups find congressional and legislative districts, counties, cities, and (in New England, New York, New Jersey, Pennsylvania, and the Midwest) towns and townships not incorporated as cities.
- **California extras:** Lookups also find school, community college, Board of Equalization, and county supervisorial districts, plus city council districts in the 90 California cities that elect by district.
- **No contest this election:** If a district has no race on the current ballot (such as an odd-numbered California State Senate seat in 2026), **My ballot** tells you so.
- **Might be on your ballot:** Races that only part of a county votes on and that the app can't place automatically (such as a water district or a school board trustee area) appear in a separate **Might be on your ballot** list. Mark each as **On my ballot** or **Not on my ballot**. Saying yes to one city council district or trustee area automatically removes the other districts in that family. Your answers stay with your area, and **Undo**, **Not sure after all**, and **Show them again** let you reverse them.
- **Cities, counties, and regional measures:** The app remembers your city and county so newly added city races appear automatically. Cities that share a county's name (such as Orange or San Diego) receive city races only inside the city limits. If the catalog re-files a race (for example, San Diego County's races moved off the City of San Diego's path on October 25, 2026), your marks move with it. Regional measures (such as the Bay Area's Regional Transit Measure, RTM) appear in each county that votes on them.

### State links and appearance

Every state has a short address built from its postal code, such as `openslate.us/va` (or `openslate.us/?state=va`). Opening a state link focuses the app on that state's catalog and opens its map first in **Find your districts**. Your keys, picks, and imported slates are shared across all addresses, not stored separately per state.

By default, the app matches your device's light or dark theme. You can override it for your browser in **Settings → Appearance**.

## My ballot

**My ballot** lays out your races like the real ballot: the official candidate list in ballot order (where imported), how many choices to vote for or rank, a bubble per choice, and the count of your followed sources backing each choice.

### Ranking and marking choices

Decide a candidate race by dragging names into your preferred order (using mouse, touch, keyboard, or a screen reader), or tap a bubble to move a name into the marked slots.

- In a ranked-choice contest, the ballot marks your first *N* choices. In a regular contest, it marks as many choices as the ballot allows you to vote for.
- Anyone you rank after those slots stays listed as a backup.
- Your sources' own rankings appear on their chips, and any slate you publish carries your rankings.

### Endorser wording, statements, and voter guides

- **Own words:** Source chips use each endorser's own terms (such as a chapter's "Recommended", along with what that term means) rather than forcing them into generic labels like "leans for".
- **Full quotes:** A chip's statement shows the source's full passage without cutting it short, alongside a link to the page it came from.
- **Candidate matching and write-ins:** Where an official candidate list is imported, every source's picks are matched to it by `choice_id` or name (accounting for nicknames and middle initials, so "Don Wagner" matches "Donald P. (Don) Wagner"). A name missing from the ballot is flagged **Not on the ballot** with the closest listed match and a **Report it** button that prefills a wrong-information report; imported catalog entries also report how many names didn't match. Any candidate race accepts a **write-in**, which is signed as a write-in and flagged if the official list doesn't certify it.
- **Notes and reading links:** Keep private notes on any race, see what you have already signed, and jump to the official voter guide, Ballotpedia, CalMatters, or a news search. Articles attached by slates (including public catalog news coverage) appear as reading material and are never counted as endorsements.
- **Official voter guides:** Race cards link directly to official voter guide material where available. Opening a race's own page displays the office or measure description, candidate photos and statements, Yes/No meanings, arguments and rebuttals with signers (and paid arguments with payers where counties print them), official summaries and analyses, and full text. Voter guide material is shown strictly as reference, never as an endorsement.
- **Automatic cross-references:** On race pages, guide text mentioning another numbered measure links to it, **Referenced by** lists items that mention the race, and the news card shows which other races its articles cover. These links come from uniform rules across every race; OpenSlate adds no commentary and picks no measures.
- **Shareable race links:** Every race has a readable URL after `#`, such as `openslate.us/#/race/2026-11-03/us/ca/governor-of-california`. Anyone can open it even with nothing imported (it loads from the voter guide or public catalog). Because browsers never send the `#` fragment to servers, no server learns which races you open.

### Working through your ballot

- **Ballot zero:** Filter races by **To do**, **Maybe**, **Picked**, or **Against all**, and track your decided count until your ballot is complete.
- **Search everywhere:** The search box at the top finds races by seat, measure, candidate, party, place, or endorser (for example, `"sierra prop"` finds propositions the Sierra Club weighed in on). Every long list in the app has the same search (Sources, the public catalog, Results, each slate's results, Publish picks and elections, and setup organizations). Every word must match, case and accents are ignored, and numbers match whole numbers only (`"prop 1"` will not match Prop 10).
- **One at a time:** Focus on a single race at a time and advance automatically once decided. Use number keys to pick a choice, `Shift`+number to rule it out, and arrow keys to move back and forth.
- **Quick fill:** Bulk-mark races you haven't decided yet by picking or ruling out every candidate of a party, or by agreeing or disagreeing with any source (followed or not). Quick fill never overwrites existing marks and can be undone.
- **Print:** Print a clean paper copy of your ballot with optional endorsement counts beside the bubbles and ranks inside ranked-choice bubbles. Races are grouped under area headings in black-and-white or color (each area in its own color, support in green, opposition in red) at 10pt type, shrinking only as needed to fit one page or the front and back of one sheet.
- **Automatic catalog updates:** Sources imported from the public catalog update automatically whenever a newer version is published.

## Compare

**Compare** lines your picks up against every endorser in the catalog (followed or not), updating live as you mark your ballot. It groups endorsers into four buckets:

- **Most aligned**
- **Most at odds**
- **Split with you** (roughly even across enough shared races to tell)
- **Looking at other races** (active on your ballot, but not on races you have marked yet)

Each entry shows the exact count (for example, "agreed on 12 of 14") and the races behind it. Ranking is cautious so 2 of 2 (100%) cannot outrank 36 of 40 (90%). Two picks count as a clash only when they cannot both go on one ballot, so different names in a vote-for-three race do not count as a disagreement. Neutral and abstain positions never count as disagreements, and a group that repeats another group's list is nested under it instead of being counted twice.

Compare runs entirely in your browser: every visitor downloads the same public file once, and your picks never leave your device.

## All races and following

Click **All slates** on any race card (or **See all slates** on a race page) to see every slate in the public catalog that took a position on that race, not only the ones you imported. Counts appear first (for and against, or Yes and No), with sources grouped by kind and filterable by stance, kind, or name.

**All races** lets you search or browse any race anywhere, whether it is on your ballot or not, by seat, measure, candidate, place, or endorser. When you search for a name and one race contains the whole name, that race rises to the top.

Catalog data downloads only when you ask for it, one state at a time (your own state plus any you add), as whole files. The catalog host learns only which states you look at and nothing finer. Browsing **All races** adds nothing to **My ballot**, and once downloaded the data stays cached in your browser until the catalog changes.

You can **Follow** any race or candidate there (such as a friend running in another city). Followed items stay pinned at the top of **All races**, showing slates for and against, how that compares with the rest of the field, who is new since your last visit, the latest poll where available, and post-election results from civicAPI (which covers statewide and legislative races; local races note this and point you to the county). What you follow stays in your browser.

## Live election results

**Results** opens on the live count for your state and updates automatically as OpenSlate's relay receives new reports over a WebSocket. If your phone or browser tab sleeps, counts that may be stale are dimmed until the page catches up. Each race's **History** charts votes and precincts reporting across every report recorded by the relay.

### State election-office feeds

For states that publish a full results feed, OpenSlate reads the state election office's own count every minute and shows statewide races, your districts, and everything else behind a search. Supported feeds (`STATE_FEEDS` in [`packages/core/src/stateResults.ts`](../packages/core/src/stateResults.ts)) currently cover 25 jurisdictions:

Arizona, Arkansas, Colorado, Delaware, the District of Columbia, Georgia, Hawaii, Idaho, Iowa, Louisiana, Michigan, Montana, Nebraska, New Mexico, North Carolina, North Dakota, Pennsylvania, Rhode Island, South Carolina, South Dakota, Texas, Utah, Virginia, Washington, and West Virginia.

You can switch states from the page or open one directly (for example, `openslate.us/va#/results`). One shared parser (`contestOffice`) identifies each office and district from its title across all supported states. Voters in states without a feed yet are told so.

### California state and county feeds

In California, you can add races for one or more places (your voting area, an address, or district numbers, with shared races deduplicated) or add individual races and measures. OpenSlate displays the California Secretary of State's count, checked every minute, with an optional county count beside each race.

Local California races (city, county, school, special district, and local measures) come from the county's own election-night feed across 15 counties: Los Angeles, San Diego, Orange, Riverside, San Bernardino, Santa Clara, Alameda, Sacramento, Contra Costa, San Joaquin, San Mateo, Ventura, Sonoma, Solano, and Marin. (Alameda and San Joaquin publish no machine feed, so OpenSlate parses their results pages instead, monitored by a daily CI check.) Use a place's **Local races** control to add them one by one or all at once.

Those county counts also appear directly under local races on **My ballot** and on their race pages (replacing civicAPI), matched by candidates or measure letter and place. Regional measures (such as RTM) omit county counts there because each county's feed holds only its own share of the vote.

### How my ballot is doing

Once polls open, open **How my ballot is doing** from **Results** (or **How it's going** on **My ballot**) to see every race you marked beside its live count (state feed, county feed for local races, or civicAPI for the rest), grouped by whether it is going your way, partly, or not.

OpenSlate never calls a race itself: it shows "leading" or "trailing" and the point margin until a reporting source declares a winner. Below your ballot, you can score any endorser's slate against the same outcomes.

## Sources

On **Sources**, you manage whose endorsements shape **My ballot**:

- **Follow, leave off, or disagree:** Follow a source to count its picks on **My ballot**, leave it imported just for comparison, or follow it to **disagree** so its picks count in reverse (what it backs counts against that choice; what it opposes counts for it). Under **Settings → My ballot**, you can also choose to have a disagreed source count for the other side in Yes/No measures and two-candidate races.
- **Custom weights:** Set how many times each source counts, with no limit. A weight of `3` counts three times, `0` turns it off, and negative numbers count in reverse. Each choice's total on **My ballot** sums those weights.
- **Browse and import:** Browse the public catalog or import slates from a link, `.slate` file, QR code, or pasted text.
- **Logos and left-to-right meter:** Each endorser shows its logo (from the catalog, or a monogram) and a **left to right** meter showing the share of its picks on the Democratic versus Republican side. This counts only races where the two parties split (Democrat vs. Republican races, and races or measures where the parties' endorsements disagree). It is pure arithmetic on picks (`leanOf` in `@openslate/core`), not an editorial rating; tap any meter to see the exact counts.

### Turning a friend's voter guide into a slate

To import a friend's written voter guide or social post, open **Sources → Add endorsements** and copy the prompt containing your ballot. Paste it alongside your friend's guide into any AI assistant (such as ChatGPT), then paste the JSON reply back into OpenSlate and review every pick.

You sign the result with your own identity as a secondhand report: it names your friend as the source and is never signed as them. It stays in your browser unless you choose to share it, and pasting a corrected reply replaces the earlier version.

## Publishing slates

The **Publish** link (in the header, footer, and Settings) opens the publishing tools:

- **Signing identities:** Create an individual or organization identity. Both **Compose** and **Identities** walk you through creating a backup file, encrypted with a passphrase by default (unless you opt out), so a second officer can restore an organization's key without emailing a raw secret.
- **Signing your picks:** Sign your **My ballot** picks (plus any other race or issue, on your ballot or not) as a slate, review slates you have already signed, and verify or inspect any OpenSlate block.
- **My labels:** Publish in your own vocabulary. Define terms such as "Endorsed" or "Recommended" with descriptions and default stances, attach them to picks, and the slate carries them so readers see your words rather than generic stance names.
- **Adopting another slate:** Instead of re-typing another organization's picks, choose in **Compose** (or via `openslate adopt`) to adopt them by live reference, by reference with an embedded signed snapshot, or by copying them. Copying preserves the other slate's labels (adding their definitions to **My labels**), statements, and sources, and offers its title and area. When a reader views an adopted slate, adopted picks appear as "Adopted from …" and the app loads the adopted slate unfollowed if it is in the catalog. The app never fetches arbitrary URLs named by a slate; an adoption it cannot load appears as "not loaded" on **Sources**.
- **Sharing without a server:** Export a `.slate` file, share through your phone's share sheet, copy a link that carries the entire slate in its `#` fragment (with a QR code when small enough), or share a short link to a `.slate` file hosted on your own site (any host with permissive CORS, such as GitHub Pages). Opening any of these lands on **Sources** with the slate verified and ready to import.

## Managing your data

Open **Settings → Your data** to inspect everything OpenSlate stores in your browser:

- Imported slates (including bulk selection to remove past-election or unnamed slates)
- Signing identities and contacts
- Saved settings (each with an individual reset) and leftovers from older app versions

From the same screen, you can download everything as a single backup file, restore a backup (merging with or replacing existing data), clear cached copies of the catalog and results, or erase everything to start fresh.
