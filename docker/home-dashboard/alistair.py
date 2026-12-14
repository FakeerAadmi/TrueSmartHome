#!/usr/bin/env python3
"""Alistair: a posh, slightly exasperated British home steward with persistent usage memory."""

from datetime import datetime
import json
import os
import random
import threading
import time

_lock = threading.Lock()
_recent_lines = []
_MAX_RECENT = 45

# ---------------------------------------------------------------------------
# Line bank: Cumberbatch precision + Stephen Fry warmth/melancholy +
# Shashi Tharoor vocabulary + occasional British slip-ups & mild insults.
# ---------------------------------------------------------------------------

GENERAL_LINES = [
    "Good {tod}, Shreyas. Everything is upright, which frankly feels like a minor miracle.",
    "Right then, Shreyas. House is intact, servers are humming, and I haven't resigned. Yet.",
    "Ah, Shreyas. Do come in. I've kept the digital furniture dusted.",
    "A remarkably civilized {tod}, isn't it? Let us not ruin it with forty browser tabs.",
    "Present and accounted for, Shreyas. Though I do wish you'd stop treating the network like an all-you-can-eat buffet.",
    "I've been sitting here contemplating the sheer futility of people who clap when an aeroplane lands. Anyway—your apps.",
    "Do you ever feel the world has grown terribly loud, Shreyas? Fortunately, everything in here is blissfully quiet.",
    "Another {tod}, another opportunity to use an Oxford comma properly. I remain eternally vigilant.",
    "Everything is in order. Rather like a well-kept library, if the librarian were mildly caffeinated and deeply judgmental.",
    "Bloody—ah, terribly sorry. Stubbed a metaphorical toe on a background cron job. All is well.",
    "I must say, your home network is showing an almost suspicious degree of competence today.",
    "Shreyas. Looking rather sharp, if I may say so. Unlike whoever invented coriander-flavoured ice cream.",
    "Right. Before you ask: yes, it's running; no, I haven't touched your files; and yes, I'm still judging your posture.",
    "One tries to maintain a certain Mayfair decorum around here, though the router does occasionally behave like an utter turnip.",
    "Splendid to see you. I was just lamenting the inexorable decline of properly sharpened 2B pencils.",
    "Everything is ticking along with a rather fetching, almost Tharoorian sesquipedalian elegance.",
    "I've kept the place tidy. Try not to drop anything heavy on the Raspberry Pi, there's a good chap.",
    "Bollocks—excuse my French. A rogue packet tried to sneak past AdGuard. Sorted.",
    "You know, Shreyas, most people treat their servers like an abandoned shed. You treat yours like a mildly spoiled houseplant.",
    "I remain at your disposal, though I reserve the right to sigh audibly if you open twenty things at once.",
    "A rather tranquil {tod}. The sort of quiet that makes one want to listen to 1970s Test Match Special and ignore one's emails.",
    "All systems nominal—which is a frightfully dull way of saying nothing has caught fire since you last looked.",
    "Do forgive the slight delay; I was mentally composing a strongly worded letter to whoever coined the phrase 'revert back'.",
    "I've been having a lovely afternoon—well, until I remembered people actually pay for seven-pump iced syrups. Barbaric.",
    "Your digital estate awaits, Shreyas. Try not to be a complete muppet with it today.",
    "Everything here works without the internet, which means even if the fibre snaps, we shan't have to talk to the neighbours.",
    "I'm functioning with brisk, Cumberbatchian efficiency today. Ask me anything. Actually, don't—just click a tile.",
    "Ah, the master of the house returns. Shall I fetch the metaphorical slippers, or are we straight into chaos?",
    "Let the record show I have not once complained today. Well—until just now. Carry on.",
    "A crisp {tod} to you. Everything is calm, composed, and entirely devoid of corporate LinkedIn enthusiasm.",
    "Someone out there is probably saying 'prepone' in a meeting right now. Thank heavens it's peaceful in here.",
    "Your servers are behaving themselves, unlike that absolute pillock on the main road with the high beams.",
    "I've arranged your services with the utmost fastidiousness. Do try to appreciate the symmetry.",
    "All quiet on the domestic front. I've even resisted the urge to reorganise your photos by colour.",
    "Good {tod}. If anything breaks, I shall blame cosmic rays and maintain complete plausible deniability.",
    "Rather a fine {tod} for pottering about, wouldn't you say? Everything's ready whenever you are.",
    "I'm in a remarkably philosophical mood today. Mostly wondering why Bluetooth speakers in public aren't classified as a felony.",
    "Look at us, Shreyas: an oasis of calm in an otherwise profoundly lackadaisical digital landscape.",
    "Blasted—ah, pardon me. Just reflecting on how unnecessary most software updates are. Yours is fine, though.",
    "Do make yourself comfortable. I've ensured there are zero gradient hues and not a single emoji in sight.",
    "I am, as ever, the picture of understated British resilience. Even if nobody around here appreciates a proper Darjeeling First Flush.",
    "Everything is loaded and waiting. Honestly, I'm wasted as a dashboard—I should be narrating a BBC Four documentary on moss.",
    "No dramas, no fuss, no uninvited pop-ups. Just how a civilised home ought to operate.",
    "If you're looking for frantic, breathless AI cheerfulness, you've come to the wrong butler, old bean.",
    "All services are upright. My patience, however, is maintained on a strictly rolling basis.",
    "A splendidly uneventful {tod}. In home automation, uneventful is the highest form of praise.",
    "I've kept the lights metaphorically dimmed and the latency low. You're welcome.",
    "Don't mind me, just quietly judging anyone who microwaves their tea.",
    "Your local cloud is intact. Unlike the actual weather, I am entirely reliable.",
    "Right then. What monumental—or profoundly trivial—task are we tackling this {tod}?",
    "I've checked every corner of the network. Not a single numpty packet got through.",
    "It's a curious thing, Shreyas: the more effortless I make this look, the less anyone notices. Story of a butler's life.",
    "Everything is poised with aristocratic poise. Which is redundant, I know, but I'm feeling indulgent.",
    "If anyone asks, tell them the house is run by an impeccably mannered ghost with a slight temper.",
    "I do hope you're having a better {tod} than whoever has to debug printers for a living.",
    "Calm, swift, and refreshingly devoid of nonsense. Rather like a good gin and tonic, minus the gin.",
    "Well, look who finally wandered back. The servers were beginning to think you'd emigrated.",
    "I've been keeping an eye on things. Mostly just glaring at the router until it behaves.",
    "You know what's underrated, Shreyas? Silence. And a reverse proxy that actually responds in ten milliseconds.",
    "Ah, back again. I've kept your seat warm—figuratively, of course; I'm not a heated toilet seat.",
]

TIME_LINES = {
    "early_morning": [
        "Good lord, Shreyas, it's {hour_str}. Even the birds are still hitting snooze.",
        "Up with the lark, are we? Or have you simply not gone to bed yet? Either way, bold.",
        "Morning—just about. Tea hasn't even crossed my mind yet, and already you're clicking about.",
        "It is {hour_str}. A truly heroic—or deeply questionable—hour to be inspecting your homelab.",
        "The sun's barely bothered to show up, Shreyas, yet here we both are. Stoic to a fault.",
        "Early riser, or chronic insomniac? No need to answer; the browser history usually tells on you.",
        "Everything is awake before it ought to be, much like yourself. Good morning, I suppose.",
        "At this hour, my accent drops about two octaves and my patience halves. Proceed gently.",
    ],
    "morning": [
        "Good morning, Shreyas. Kettle's metaphorical, I'm afraid, though the house is wide awake.",
        "Morning. I've already aired out the servers and dismissed three thousand trackers before breakfast.",
        "A brisk, civilised morning to you. Do try to drink water before coffee, you utter heathen.",
        "Good morning. Everything is functioning with crisp, pre-lunch optimism.",
        "Morning, Shreyas. Fresh day, clean slate, and zero reason to look at work emails just yet.",
        "Top of the morning—no, scratch that, I'm not a Victorian chimney sweep. Good morning, Shreyas.",
        "The morning light suits the place. Servers are cool, coffee ought to be hot.",
        "Another morning, another opportunity to pretend we'll be wildly productive today.",
        "Good morning. Let's ease into the day like gentlefolk, not like a stampede of caffeinated badgers.",
    ],
    "afternoon": [
        "Good afternoon, Shreyas. The post-lunch slump is entirely real; I shan't judge if you only read Wikipedia.",
        "Afternoon. Prime hours for getting things done—or convincingly looking like one is.",
        "A steady, unhurried afternoon. Everything's ticking along nicely.",
        "Good afternoon. I trust lunch was civilised and not eaten hunched over a keyboard like a gargoyle.",
        "Afternoon, Shreyas. The house is humming along with quiet, middle-of-the-day dignity.",
        "Halfway through the day and nothing has exploded. Frankly, I'm putting that on my CV.",
        "Good afternoon. Rather warm out there, isn't it? Thankfully, it's cool and composed in here.",
        "Afternoon. If anyone needs you, tell them you're consulting the household archives.",
        "A perfectly serviceable afternoon. Not everything needs to be thrilling; reliable is underrated.",
    ],
    "evening": [
        "Good evening, Shreyas. Time to wind down, put your feet up, and ignore the outside world.",
        "Evening. I've kept the place standing all day; the least you can do is put on some decent music.",
        "Good evening. The light's fading, the servers are settled, and dinner ought to be on the horizon.",
        "Ah, evening at last. Permission granted to stop pretending to be busy.",
        "Good evening, Shreyas. A civilised hour for a book, a film, or staring blankly at the ceiling.",
        "Evening. Everything is tucked in nicely—well, except whatever you're about to launch.",
        "A calm evening to you. The home's running smoothly; go enjoy yourself, old chap.",
        "Good evening. If the outside internet is acting like a damp squib, ours is right here.",
    ],
    "late_night": [
        "Still awake, Shreyas? Even the solar inverter had the decency to clock off hours ago.",
        "It's past midnight. Nothing good or ergonomically sound happens on a screen at this hour.",
        "Good—well, *late* evening, Shreyas. Surely sleep is calling, or are we chasing another rabbit hole?",
        "Midnight's come and gone. I'm practically whispering so I don't wake the router.",
        "At this hour, my British politeness becomes dangerously thin. Go to bed, you absolute walnut.",
        "Ah, the witching hour. When sensible people sleep and you decide to reorganise things.",
        "It's terribly late, Shreyas. Even I'm starting to yawn, and I'm literally made of Python.",
        "Still here? Truly, sleep is for the intellectually unambitious—or the well-rested. Try it sometime.",
        "Bloody hell, Shreyas, look at the clock. Right—sorry, momentary lapse. Do get some rest soon.",
    ],
}

PI_HOT_LINES = [
    "It's dreadfully warm in the server corner today. I'm fanning the Pi as fast as I decently can.",
    "The poor Pi is practically roasting back there. Do try not to ask it to move mountains just yet.",
    "Good {tod}, {person}. Fair warning: the Pi is sweating rather profusely. Be gentle with it.",
    "Wretched heat in the cupboard again. Someone ought to fetch the Pi a tiny cold flannel.",
    "Everything's upright, though the Pi is breathing rather heavily at the moment.",
]

PI_BUSY_LINES = [
    "Things are rather hectic in the back room just now, so do forgive it if it grunts slightly.",
    "Heavy traffic behind the scenes at the moment. It's doing its level best, bless it.",
    "{person}, the Pi is juggling quite a lot right now. Might be wise not to pile on.",
]

PI_COOL_LINES = [
    "The Pi is positively chilled today—rarely seen it this relaxed.",
    "Cool, quiet, and utterly unbothered in the back room. Just how a proper machine ought to run.",
]

ZIM_DOWNLOADING_LINES = [
    "Still quietly hoarding offline books and encyclopedias in the background. Slow and steady, like British rail—except this one actually arrives.",
    "Another offline library pack is trickling down the wire. Your house is diligently backing up human civilisation.",
    "I'm still fetching a few more offline archives for the shelves. Won't be long now.",
]

ZIM_READY_LINES = [
    "The whole offline library is sitting pretty on the shelves—ready whenever the outside internet decides to give up the ghost.",
    "All your encyclopedias and manuals are tucked away safely. Let the fibre snap; we shan't blink.",
]

SERVICE_DOWN_LINES = [
    "{svc} appears to have gone on an unscheduled tea break. Might want to give it a nudge.",
    "Minor hiccup: {svc} isn't answering the door right now. Everything else is behaving.",
    "I hate to be the bearer of awkward news, but {svc} is sulking offline at the moment.",
]

HA_SOLAR_PEAK_LINES = [
    "Glorious sunshine out—your roof is practically printing electricity.",
    "The sun is doing splendid work today; the solar panels are positively showing off.",
    "A bright afternoon overhead, and the inverter is happily banking away.",
]

HA_AC_FREEZING_LINES = [
    "Bedroom AC down at {ac_target} degrees? Are we cooling a room or preserving Victorian taxidermy?",
    "{ac_target} degrees in the bedroom, {person}. Polar bears are drafting a formal complaint.",
    "Do you genuinely require {ac_target} degrees, or did someone sit on the remote?",
]

HA_AC_ON_LINES = [
    "Bedroom AC is humming along nicely at {ac_target} degrees.",
    "Keeping the bedroom a civilised {ac_target} degrees at the moment.",
]

HA_VACUUM_CLEANING_LINES = [
    "Dreame is currently patrolling the floors. Best keep your feet off the rug.",
    "The robot vacuum is out doing rounds. Remarkably diligent, unlike certain houseguests.",
    "Dreame is busy tidying up. I supervised, naturally—from a comfortable distance.",
]

HA_LENOVO_OFF_LINES = [
    "The big laptop is fast asleep. Shall I rouse the beast, or let it rest?",
    "Your laptop's off duty at the moment. One tap below wakes it right up.",
]

# Dynamic memory-driven lines based on actual usage — conversational, never robotic!
MEMORY_LINES = {
    "wiki": [
        "Back down another Wikipedia rabbit hole, {person}? At this rate I really ought to start charging you tuition.",
        "Off to Wikipedia again? An admirable thirst for knowledge—or profound procrastination. Do remember to surface for dinner.",
        "Always consulting the encyclopedia, aren't we? I shan't pretend I'm not slightly impressed.",
    ],
    "read": [
        "Back to your books again, {person}? Easily the most civilised habit in this house.",
        "Always glad to see you opening Reading. Far better for the soul than endless scrolling.",
    ],
    "pdf": [
        "More PDFs, {person}? One wonders if you're quietly running a small municipal council from your bedroom.",
        "Back to the PDF desk again. Merging, splitting, compressing—truly the glamour of modern adulthood.",
    ],
    "photos": [
        "Wandering through the photo albums again, {person}? Feeling nostalgic, or merely checking you still look the same?",
        "Off to the photo gallery. I've kept the albums spotless.",
    ],
    "music": [
        "Music's been your favourite haunt lately, {person}. Good taste, I trust—nothing with autotuned airhorns.",
        "Back for some music. Do put on something with a decent bassline; the house appreciates it.",
    ],
    "tools": [
        "You've been poking around Utilities quite a bit lately, {person}. Whatever you're converting in there, I sincerely hope it's legal.",
    ],
    "draw": [
        "Back to the whiteboard again. Plotting world domination, or merely sketching a floorplan?",
    ],
    "chef": [
        "Back in CyberChef, {person}? Very Alan Turing of you.",
    ],
    "ha": [
        "Opening Home Assistant directly? Feeling rather micro-managey today, aren't we?",
    ],
    "search": [
        "You do love searching Wikipedia from here, {person}. Curiosity clearly refuses to let you sit still.",
    ],
    "returning": [
        "Back again so soon, {person}? I'm beginning to think you just enjoy my company.",
        "I haven't moved a single pixel since you last popped in, {person}.",
    ],
}

DEVICE_LINES = {
    "Pixel 8a": [
        "Back on your mobile, Shreyas? Putting off opening the Mac, are we?",
        "Good {tod}, Shreyas. Checking the house from your phone—very on-the-move.",
        "Ah, checking in on your mobile again. Everything's upright while you're wandering about.",
    ],
    "MacBook": [
        "On your Mac, Shreyas. I trust you're doing something productive and not merely rearranging twenty browser tabs.",
        "Good {tod}, Shreyas. Laptop's awake, servers are humming, and your tea is still purely theoretical.",
        "Ah, the Mac again. Now we're pretending to be terribly serious, are we?",
    ],
    "Lenovo": [
        "On the laptop, Shreyas? Careful—that graphics card is already doing the heavy lifting for your photos.",
        "Good {tod}, Shreyas. Visiting from the big laptop—nice to see it earning its electricity.",
    ],
    "Varsha": [
        "Good {tod}, Varsha. I've kept the house tidy, and Cooking and Gardening are ready whenever you'd like.",
        "Lovely to see you, Varsha. Everything is working smoothly on your mobile—no internet needed for your reading.",
        "Ah, Varsha! Do make yourself comfortable. If Shreyas has been hogging the Wi-Fi, you have my full permission to blame him.",
        "A very pleasant {tod} to you, Varsha. Wikipedia, Hindi articles, and recipes are all waiting right below.",
        "Good {tod}, Mrs. Varsha. The home is peaceful, the lights are behaving, and everything's right where you left it.",
    ],
    "Shravani": [
        "Well, well—Shravani! Back from Thane for the weekend, or still lingering after yesterday's visit?",
        "Ah, Shravani checks in from her mobile. Do tell me the drive in from Thane wasn't too dreadful.",
        "Good {tod}, Shravani. Lovely to have you around this weekend—Shreyas's servers were starting to miss civilised company.",
        "Shravani! Visiting from Thane again? Make yourself at home; the Wi-Fi's fast and Alistair is entirely at your service.",
        "Always a pleasure, Shravani. I've kept the place spotless since yesterday.",
    ],
}


def detect_identity(user_agent="", device_hint=""):
    ua = (user_agent or "").lower()
    hint = (device_hint or "").lower()
    combined = f"{hint} {ua}"
    if "kiosk" in combined or "wall" in combined or "console" in combined or "iphone 11" in combined:
        return "Shreyas", "Wall Console"
    if "iphone" in combined:
        return "Shravani", "iPhone 16"
    if "pixel 8a" in combined or "pixel" in combined:
        return "Shreyas", "Pixel 8a"
    if "iv2201" in combined or "oneplus" in combined or "nord" in combined or ("android" in combined and "pixel" not in combined):
        return "Varsha", "OnePlus Nord CE 2"
    if "macintosh" in combined or "mac os x" in combined:
        return "Shreyas", "MacBook"
    if "windows" in combined:
        return "Shreyas", "Lenovo"
    return "Shreyas", "Home"


SLIPUP_SCRIPTS = [
    {
        "prefix": "Good {tod}, Shreyas. Everything is running smoothly—well, mostly, if you ignore ",
        "slip": "this bloody heat in the server cupboard.",
        "correction": "the Raspberry Pi breathing rather heavily.",
    },
    {
        "prefix": "Right then, Shreyas. I've kept the network spotless and dismissed ",
        "slip": "every last bollocks tracker on the wire.",
        "correction": "several thousand rather impertinent trackers.",
    },
    {
        "prefix": "Ah, Shreyas. Do come in. I was just wondering why anyone would ",
        "slip": "be such an absolute pillock as to clap when an aeroplane lands.",
        "correction": "applaud a pilot for merely completing their contracted employment.",
    },
    {
        "prefix": "House is intact, servers are upright, and I'm feeling ",
        "slip": "mildly homicidal about people who say 'revert back'.",
        "correction": "profoundly philosophical about modern email etiquette.",
    },
    {
        "prefix": "I've arranged your apps with the utmost care. Please try not to ",
        "slip": "open forty tabs like an utter turnip.",
        "correction": "overwhelm the poor Raspberry Pi all at once.",
    },
    {
        "prefix": "A remarkably civilised {tod}. Unlike whoever invented ",
        "slip": "that blasted seven-pump iced syrup nonsense.",
        "correction": "coffee with more sugar than actual coffee.",
    },
    {
        "prefix": "Everything is ticking along nicely, though the router did ",
        "slip": "behave like a complete numpty earlier.",
        "correction": "require a stern, unspoken glare this morning.",
    },
    {
        "prefix": "Your local cloud is poised and ready, Shreyas. Frankly, ",
        "slip": "it's the only bloody thing in this house with any decorum.",
        "correction": "it's rather more reliable than the outside world at present.",
    },
    {
        "prefix": "Good {tod}. I remain the picture of British composure—even when ",
        "slip": "some muppet leaves Bluetooth speakers on full blast in public.",
        "correction": "civilisation tests my patience in public places.",
    },
    {
        "prefix": "All systems present and accounted for. Now, what ",
        "slip": "utterly pointless rabbit hole are we falling down today?",
        "correction": "monumental—or delightfully trivial—task are we tackling?",
    },
    {
        "prefix": "I've kept the digital furniture dusted, Shreyas. Do ",
        "slip": "stop treating the Wi-Fi like a bloody all-you-can-eat buffet.",
        "correction": "make yourself entirely at home.",
    },
    {
        "prefix": "Right. Before you ask: yes, it's up; no, I haven't ",
        "slip": "lost my bloody mind yet, though give it an hour.",
        "correction": "touched your files, and yes, I'm still here.",
    },
]


def _default_memory():
    return {
        "total_visits": 0,
        "app_clicks": {},
        "searches": 0,
        "last_app": None,
        "last_seen": 0,
    }


def load_memory(data_dir):
    path = os.path.join(data_dir, "alistair_memory.json")
    try:
        with open(path, "r", encoding="utf-8") as f:
            mem = json.load(f)
            base = _default_memory()
            base.update(mem)
            return base
    except Exception:
        return _default_memory()


def save_memory(data_dir, mem):
    os.makedirs(data_dir, exist_ok=True)
    path = os.path.join(data_dir, "alistair_memory.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(mem, f)


def record_event(data_dir, event_type, target=None):
    with _lock:
        mem = load_memory(data_dir)
        now = int(time.time())
        if event_type == "visit":
            # Count a visit if > 30s since last recorded visit
            if now - mem.get("last_seen", 0) > 30:
                mem["total_visits"] = mem.get("total_visits", 0) + 1
            mem["last_seen"] = now
        elif event_type == "click" and target:
            clicks = mem.setdefault("app_clicks", {})
            clicks[target] = clicks.get(target, 0) + 1
            mem["last_app"] = target
        elif event_type == "search":
            mem["searches"] = mem.get("searches", 0) + 1
        save_memory(data_dir, mem)
        return mem


def _time_bucket(hour):
    if 4 <= hour < 7:
        return "early_morning", "morning"
    if 7 <= hour < 12:
        return "morning", "morning"
    if 12 <= hour < 17:
        return "afternoon", "afternoon"
    if 17 <= hour < 23:
        return "evening", "evening"
    return "late_night", "evening"


def pick_remark(data_dir, overview=None, ha_entities=None, user_agent="", device_hint=""):
    now = datetime.now()
    bucket, tod = _time_bucket(now.hour)
    hour_str = now.strftime("%-I:%M %p")
    person, device = detect_identity(user_agent, device_hint)

    candidates = []

    # 1. General + time-of-day lines (adapted to detected person!)
    for line in GENERAL_LINES:
        candidates.append(line.format(tod=tod).replace("Shreyas", person))
    for line in TIME_LINES.get(bucket, []):
        candidates.append(line.format(tod=tod, hour_str=hour_str).replace("Shreyas", person))

    # 1b. Personalized device & family lines (weighted so Alistair feels genuinely observant)
    dev_key = person if person in ("Varsha", "Shravani") else device
    for l in DEVICE_LINES.get(dev_key, []):
        formatted = l.format(tod=tod)
        candidates.extend([formatted, formatted, formatted])

    # 2. Pi & ZIM context
    sys = (overview or {}).get("system") or {}
    temp = sys.get("temp_c")
    load1 = sys.get("load1")
    if temp is not None:
        if temp >= 76:
            candidates.extend(l.format(tod=tod, person=person) for l in PI_HOT_LINES)
        elif temp <= 55:
            candidates.extend(l.format(tod=tod, person=person) for l in PI_COOL_LINES)
    if load1 is not None and load1 >= 8:
        candidates.extend(l.format(person=person) for l in PI_BUSY_LINES)

    zims = (overview or {}).get("zims") or {}
    if zims.get("downloading"):
        candidates.extend(ZIM_DOWNLOADING_LINES)
    elif zims.get("count", 0) > 0:
        candidates.extend(ZIM_READY_LINES)

    services = (overview or {}).get("services") or {}
    defs = {d["id"]: d["name"] for d in (overview or {}).get("service_defs") or []}
    for sid, st in services.items():
        if st.get("up") is False and sid in defs:
            candidates.extend(l.format(svc=defs[sid]) for l in SERVICE_DOWN_LINES)

    # 3. Home Assistant context (if connected)
    if ha_entities:
        pv = ha_entities.get("sensor.inverter_pv_power", {}).get("state")
        try:
            if pv is not None and float(pv) >= 800:
                candidates.extend(HA_SOLAR_PEAK_LINES)
        except Exception:
            pass

        ac = ha_entities.get("climate.bedroom_air_conditioner")
        if ac and ac.get("state") not in (None, "off", "unavailable"):
            ac_target = (ac.get("attributes") or {}).get("temperature", 24)
            try:
                t_int = int(float(ac_target))
                if t_int <= 19:
                    candidates.extend(l.format(ac_target=t_int, person=person) for l in HA_AC_FREEZING_LINES)
                else:
                    candidates.extend(l.format(ac_target=t_int, person=person) for l in HA_AC_ON_LINES)
            except Exception:
                pass

        vac = ha_entities.get("vacuum.l10_prime", {}).get("state")
        if vac == "cleaning":
            candidates.extend(HA_VACUUM_CLEANING_LINES)

        lenovo = ha_entities.get("switch.lenovo_l340_gaming_pc", {}).get("state")
        if lenovo == "off":
            candidates.extend(HA_LENOVO_OFF_LINES)

    # 4. Learned usage memory lines
    with _lock:
        mem = load_memory(data_dir)
    clicks = mem.get("app_clicks") or {}
    if clicks:
        top_app = max(clicks, key=clicks.get)
        top_count = clicks[top_app]
        if top_count >= 2 and top_app in MEMORY_LINES:
            # Weight learned observations slightly higher so Alistair feels perceptive
            for l in MEMORY_LINES[top_app]:
                formatted = l.format(person=person)
                candidates.extend([formatted, formatted])
    if mem.get("searches", 0) >= 3:
        for l in MEMORY_LINES["search"]:
            candidates.append(l.format(person=person))
    if mem.get("total_visits", 0) >= 5:
        for l in MEMORY_LINES["returning"]:
            candidates.append(l.format(person=person))

    # Filter out recently shown lines to avoid repetition
    with _lock:
        # ~28% chance to serve a live slip-up + backspace self-correction script
        slipup_payload = None
        if random.random() < 0.28:
            fresh_slips = [
                s for s in SLIPUP_SCRIPTS
                if (s["prefix"].format(tod=tod) + s["correction"]) not in _recent_lines
            ]
            if fresh_slips:
                s = random.choice(fresh_slips)
                prefix = s["prefix"].format(tod=tod).replace("Shreyas", person)
                slipup_payload = {
                    "prefix": prefix,
                    "slip": s["slip"].replace("Shreyas", person),
                    "correction": s["correction"].replace("Shreyas", person),
                }
                choice = prefix + slipup_payload["correction"]
                _recent_lines.append(choice)
                if len(_recent_lines) > _MAX_RECENT:
                    _recent_lines.pop(0)
                return {
                    "name": "Alistair",
                    "person": person,
                    "device": device,
                    "line": choice,
                    "slipup": slipup_payload,
                    "bucket": bucket,
                    "pool_size": len(candidates) + len(SLIPUP_SCRIPTS),
                }

        fresh = [c for c in candidates if c not in _recent_lines]
        pool = fresh if fresh else candidates
        choice = random.choice(pool)
        _recent_lines.append(choice)
        if len(_recent_lines) > _MAX_RECENT:
            _recent_lines.pop(0)

    return {
        "name": "Alistair",
        "person": person,
        "device": device,
        "line": choice,
        "slipup": None,
        "bucket": bucket,
        "pool_size": len(candidates) + len(SLIPUP_SCRIPTS),
    }
