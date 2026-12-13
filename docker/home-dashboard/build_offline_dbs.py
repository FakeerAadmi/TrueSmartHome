#!/usr/bin/env python3
"""Builds the offline SQLite knowledge database (birds, movies, jokes_riddles, facts)
for home.pi.local from downloaded JSON datasets and curated local indexes.
"""

import json
import os
import re
import sqlite3

from bird_names_i18n import BIRD_I18N
from bollywood_seed import BOLLYWOOD_MOVIES
from facts_seed import FACTS

HERE = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(HERE, "data")
BUILD_DIR = "/tmp/offline_build"
DB_PATH = os.path.join(DATA_DIR, "offline_dbs.db")

# Curated Indian (Maharashtra/Western Ghats/Urban) + Global Bird ID Index
BIRDS = [
    ("Indian Peafowl", "Pavo cristatus", "Phasianidae", "India", "Large", "Blue,Green,Iridescent", "Forest & Woodland", "Conical / Seed", "Loud piercing 'may-awe' trumpet call", "Male has iridescent blue neck and sweeping ocellated train; female is mottled brown with white belly and crest.", "Least Concern"),
    ("Coppersmith Barbet", "Psilopogon haemacephalus", "Megalaimidae", "India", "Tiny", "Green,Red/Orange,Yellow", "Garden & Urban", "Conical / Seed", "Monotonous metallic 'tuk-tuk-tuk' like a coppersmith's hammer", "Plump leaf-green body, crimson forehead and breast-band, yellow throat and eye-ring; bobs head while calling.", "Least Concern"),
    ("Purple Sunbird", "Cinnyris asiaticus", "Nectariniidae", "India", "Tiny", "Black,Blue,Iridescent,Yellow", "Garden & Urban", "Curved / Nectar", "High-pitched metallic 'cheewit-cheewit' and rapid trill", "Breeding male is glossy metallic purple-black; female and non-breeding male are olive-brown above and bright yellow below with thin curved bill.", "Least Concern"),
    ("Red-vented Bulbul", "Pycnotus cafer", "Pycnonotidae", "India", "Small", "Black,Brown,Red/Orange,White", "Garden & Urban", "Slender / Insect", "Cheerful 'be-careful' or 'ginger-beer' whistle", "Sooty-black crested head, scaly brown back, white rump, and unmistakable bright crimson patch under the tail.", "Least Concern"),
    ("Red-whiskered Bulbul", "Pycnonotus jocosus", "Pycnonotidae", "India", "Small", "Brown,White,Red/Orange,Black", "Garden & Urban", "Slender / Insect", "Sharp, musical 'kink-a-jou' 3-note call", "Tall pointed black crest, crisp white cheeks bordered in black, small red ear-patch, and red undertail.", "Least Concern"),
    ("Rose-ringed Parakeet", "Psittacula krameri", "Psittaculidae", "India & Global", "Medium", "Green,Red/Orange", "Garden & Urban", "Hooked / Fruit", "Loud, sharp screeching 'kee-ak' in flight", "Vibrant emerald-green plumage, bright red hooked bill, long tapered blue-green tail; male sports a black and rose-pink neck collar.", "Least Concern"),
    ("Plum-headed Parakeet", "Psittacula cyanocephala", "Psittaculidae", "India", "Medium", "Green,Red/Orange,Blue", "Forest & Woodland", "Hooked / Fruit", "Musical two-note 'tooey-tooey' whistle", "Male has rich plum-red head shading to violet-blue on nape with a black collar; female has slate-grey head with yellow collar.", "Least Concern"),
    ("Indian Roller", "Coracias benghalensis", "Coraciidae", "India", "Medium", "Blue,Brown,Iridescent", "Grassland & Open", "Dagger / Fish", "Harsh grating 'chack-chack' chatter", "Perched it shows rufous-brown breast and greenish back; in flight, wings flash dazzling bands of turquoise and deep cobalt blue.", "Least Concern"),
    ("Black Drongo", "Dicrurus macrocercus", "Dicruridae", "India", "Small", "Black", "Grassland & Open", "Slender / Insect", "Harsh 'tee-hee' and clever mimicry of shikra calls", "Glossy jet-black bird with a deeply forked 'fishtail', bold upright perch on wires, and aggressive aerial insect hawking.", "Least Concern"),
    ("Common Kingfisher", "Alcedo atthis", "Alcedinidae", "India & Global", "Tiny", "Blue,Red/Orange,White", "Wetland & Water", "Dagger / Fish", "High, shrill 'chee-kee' whistled in low bullet flight", "Electric turquoise-blue back, bright rufous-orange underparts and ear-patch, white throat, and dagger-like black bill.", "Least Concern"),
    ("White-throated Kingfisher", "Halcyon smyrnensis", "Alcedinidae", "India", "Medium", "Blue,Brown,White,Red/Orange", "Garden & Urban", "Dagger / Fish", "Loud rattling laugh 'ki-ki-ki-ki-ki'", "Chocolate-brown head and belly, brilliant turquoise wings and tail, crisp white throat/bib, and heavy coral-red bill. Often hunts far from water.", "Least Concern"),
    ("Pied Kingfisher", "Ceryle rudis", "Alcedinidae", "India & Global", "Medium", "Black,White", "Wetland & Water", "Dagger / Fish", "Sharp rapid 'chirruk-chirruk' while hovering", "Unmistakable black-and-white dappled plumage, shaggy crest, and habit of hovering stationary over water before plunging headfirst.", "Least Concern"),
    ("Greater Coucal", "Centropus sinensis", "Cuculidae", "India", "Large", "Black,Brown,Red/Orange", "Garden & Urban", "Hooked / Fruit", "Deep resonant booming 'coop-coop-coop' at dawn", "Crow-sized glossy black bird with rich chestnut-brown wings, ruby-red eyes, and a long broad tail; walks slowly through undergrowth.", "Least Concern"),
    ("Asian Koel", "Eudynamys scolopaceus", "Cuculidae", "India", "Medium", "Black,Brown,White,Red/Orange", "Garden & Urban", "Slender / Insect", "Rising 'ku-oo, ku-oo, ku-oo' crescendo in summer", "Male is glossy bluish-black with crimson eyes and pale greenish bill; female is dark brown heavily spotted and barred with white.", "Least Concern"),
    ("Spotted Owlet", "Athene brama", "Strigidae", "India", "Small", "Brown,White,Yellow", "Garden & Urban", "Hooked / Raptor", "Harsh screeching 'chirurr-chirurr' chatter at dusk", "Compact grey-brown owl heavily spotted in white, bright golden-yellow eyes framed by white eyebrows, no ear tufts.", "Least Concern"),
    ("Barn Owl", "Tyto alba", "Tytonidae", "India & Global", "Medium", "White,Brown", "Grassland & Open", "Hooked / Raptor", "Eerie rasping shriek; never hoots", "Pale golden-buff back, pure white underparts, and unmistakable heart-shaped white facial disc with dark eyes.", "Least Concern"),
    ("Common Myna", "Acridotheres tristis", "Sturnidae", "India & Global", "Small", "Brown,Black,Yellow,White", "Garden & Urban", "Slender / Insect", "Varied noisy squawks, clicks, and whistles", "Vinous-brown body, black hood, bright yellow bill and bare yellow eye-patch; flashes large white wing patches in flight.", "Least Concern"),
    ("Jungle Babbler", "Argya striata", "Leiothrichidae", "India", "Small", "Brown,Grey,Yellow", "Garden & Urban", "Slender / Insect", "Incessant squeaky chattering in noisy flocks", "Earthy grey-brown scruffy plumage, pale yellow eye and bill; almost always seen in tight flocks of 'Seven Sisters' foraging in leaf litter.", "Least Concern"),
    ("Oriental Magpie-Robin", "Copsychus saularis", "Muscicapidae", "India", "Small", "Black,White", "Garden & Urban", "Slender / Insect", "Rich, varied melodic flute-like song at dawn", "Cocked tail held upright; male is glossy black with white belly and bold white wing-bar, female is slate-grey where male is black.", "Least Concern"),
    ("Indian Robin", "Copsychus fulicatus", "Muscicapidae", "India", "Tiny", "Black,Brown,White,Red/Orange", "Grassland & Open", "Slender / Insect", "Sharp 'chur-r' and soft warble", "Male is glossy black with white shoulder patch and rusty-red vent under a cocked tail; female is brownish-grey with rufous vent.", "Least Concern"),
    ("Asian Green Bee-eater", "Merops orientalis", "Meropidae", "India", "Tiny", "Green,Blue,Yellow", "Grassland & Open", "Slender / Insect", "Liquid trilling 'tree-tree-tree' from perch", "Slender emerald-green bird with golden-bronze crown, black eye-stripe, turquoise throat, and two long pin-like central tail feathers.", "Least Concern"),
    ("Eurasian Hoopoe", "Upupa epops", "Upupidae", "India & Global", "Medium", "Brown,Black,White", "Grassland & Open", "Curved / Nectar", "Soft far-carrying 'oop-oop-oop' three-note call", "Cinnamon-pink body, bold black-and-white zebra-striped wings, long slender decurved bill, and dramatic fan-like black-tipped crest.", "Least Concern"),
    ("Shikra", "Accipiter badius", "Accipitridae", "India", "Medium", "Grey,White,Red/Orange", "Garden & Urban", "Hooked / Raptor", "Sharp two-note 'tit-whee' whistle", "Compact woodland hawk; adult is blue-grey above with fine rusty barring below and ruby-red eyes; glides with quick wingbeats.", "Least Concern"),
    ("Black Kite", "Milvus migrans", "Accipitridae", "India & Global", "Large", "Brown", "Raptor & Sky", "Hooked / Raptor", "Quavering shrill whistling 'kwee-err-err'", "Dark brown urban raptor soaring effortlessly on thermals; identified by its shallowly forked tail that twists as a rudder.", "Least Concern"),
    ("Brahminy Kite", "Haliastur indus", "Accipitridae", "India", "Large", "Red/Orange,White", "Wetland & Water", "Hooked / Raptor", "Nasal bleating 'keeyew' mew", "Striking chestnut-rufous wings and back contrasting with a snow-white head, neck, and breast; black wingtips.", "Least Concern"),
    ("Cattle Egret", "Bubulcus ibis", "Ardeidae", "India & Global", "Medium", "White,Yellow,Red/Orange", "Grassland & Open", "Dagger / Fish", "Low croaking 'rick-rack' at roosts", "Stocky white heron with yellow bill; develops golden-orange plumes on crown, breast, and back during breeding; follows livestock.", "Least Concern"),
    ("Great Egret", "Ardea alba", "Ardeidae", "India & Global", "Large", "White,Black,Yellow", "Wetland & Water", "Dagger / Fish", "Deep harsh croak", "Very tall, slender all-white heron with long S-curved neck, black legs, and yellow dagger bill (turns black in breeding).", "Least Concern"),
    ("Indian Pond Heron", "Ardeola grayii", "Ardeidae", "India", "Medium", "Brown,White", "Wetland & Water", "Dagger / Fish", "Harsh croaking squawk when flushed", "Camouflaged earthy-brown streaking when crouched motionless by water; suddenly flashes dazzling white wings on takeoff.", "Least Concern"),
    ("Red-wattled Lapwing", "Vanellus indicus", "Charadriidae", "India", "Medium", "Brown,Black,White,Red/Orange", "Grassland & Open", "Slender / Insect", "Loud frantic 'did-he-do-it, pity-to-do-it!'", "Brown back, black head and breast, crisp white side-stripe, long yellow legs, and bright red fleshy wattle in front of each eye.", "Least Concern"),
    ("Laughing Dove", "Spilopelia senegalensis", "Columbidae", "India & Global", "Small", "Brown,Grey,Black", "Garden & Urban", "Conical / Seed", "Soft bubbling five-note 'coo-coo-cooroo-coo'", "Slim pinkish-brown dove with blue-grey wing edges and a distinct checkered black-and-copper necklace across the throat.", "Least Concern"),
    ("Spotted Dove", "Spilopelia chinensis", "Columbidae", "India", "Medium", "Brown,Black,White", "Garden & Urban", "Conical / Seed", "Gentle rhythmic 'croo-croo-crook'", "Warm buff-brown plumage with a broad black half-collar on the nape densely speckled with crisp white spots.", "Least Concern"),
    ("Rock Pigeon", "Columba livia", "Columbidae", "India & Global", "Medium", "Grey,Blue,Iridescent", "Garden & Urban", "Conical / Seed", "Rolling throat 'coo-rroo-coo'", "Slate-grey body, iridescent green-and-purple neck sheen, two bold black bars on the wings, and white cere at bill base.", "Least Concern"),
    ("House Sparrow", "Passer domesticus", "Passeridae", "India & Global", "Tiny", "Brown,Grey,Black,White", "Garden & Urban", "Conical / Seed", "Familiar cheerful 'cheep-cheep' chirping", "Male has grey crown, chestnut nape, and black throat bib; female is plain streaky buff-brown with a pale eyebrow.", "Least Concern"),
    ("Baya Weaver", "Ploceus philippinus", "Ploceidae", "India", "Tiny", "Yellow,Brown", "Grassland & Open", "Conical / Seed", "Wheezy chorus ending in a long 'cheee-ee'", "Sparrow-like; breeding male wears a bright golden-yellow crown and breast. Famous for weaving pendulous bottle-shaped grass nests.", "Least Concern"),
    ("Scaly-breasted Munia", "Lonchura punctulata", "Estrildidae", "India", "Tiny", "Brown,White", "Grassland & Open", "Conical / Seed", "Soft high 'kit-kit' flock contact note", "Tiny finch with rich chestnut head and upperparts, dark conical bill, and white belly cleanly scalloped with brown fish-scale markings.", "Least Concern"),
    ("Indian Golden Oriole", "Oriolus kundoo", "Oriolidae", "India", "Small", "Yellow,Black", "Forest & Woodland", "Slender / Insect", "Fluty liquid 'peelolo' whistle", "Male is brilliant marigold-yellow with black wings and a short black stripe through the red eye; female is greenish-yellow.", "Least Concern"),
    ("Rufous Treepie", "Dendrocitta vagabunda", "Corvidae", "India", "Medium", "Brown,Black,Grey,White", "Forest & Woodland", "Hooked / Fruit", "Loud metallic 'bob-o-link' or 'ko-ki-la'", "Cinnamon-rufous body, sooty-black hood, silvery-grey wing patch, and an extraordinarily long grey tail tipped in black.", "Least Concern"),
    ("House Crow", "Corvus splendens", "Corvidae", "India", "Medium", "Black,Grey", "Garden & Urban", "Hooked / Fruit", "Nasally flat 'kaaw-kaaw'", "Glossy black crown, face, wings, and tail contrasting cleanly with a smoky-grey nape, collar, and breast.", "Least Concern"),
    ("White-browed Wagtail", "Motacilla maderaspatensis", "Motacillidae", "India", "Small", "Black,White", "Wetland & Water", "Slender / Insect", "Loud whistling 'chee-weet' and rapid song", "Largest Indian wagtail; jet-black above with a bold white eyebrow, white wing-bar, and white belly; constantly bobs tail.", "Least Concern"),
    ("Common Tailorbird", "Orthotomus sutorius", "Cisticolidae", "India", "Tiny", "Green,Brown,White", "Garden & Urban", "Slender / Insect", "Loud repetitive 'to-weet, to-weet, to-weet'", "Tiny olive-green warbler with a rusty-red forehead, white underparts, and a cocked tail. Stitches leaves together with spider silk.", "Least Concern"),
    ("Ashy Prinia", "Prinia socialis", "Cisticolidae", "India", "Tiny", "Grey,Brown,White", "Garden & Urban", "Slender / Insect", "Sharp 'twee-twee-twee' and electric snap", "Slaty-grey head and back, warm buff underparts, red eyes, and a long graduated tail held jauntily upright.", "Least Concern"),
    ("Indian Grey Hornbill", "Ocyceros birostris", "Bucerotidae", "India", "Large", "Grey,Black,White", "Garden & Urban", "Hooked / Fruit", "Kite-like squealing 'keee-aaa'", "Medium-large brownish-grey hornbill with a long curved dark bill topped by a small pointed casque; glides heavily.", "Least Concern"),
    ("Malabar Pied Hornbill", "Anthracoceros coronatus", "Bucerotidae", "India", "Large", "Black,White,Yellow", "Forest & Woodland", "Hooked / Fruit", "Loud raucous cackling 'kak-kak'", "Black upperparts, white belly and outer tail feathers, and a huge pale yellow bill topped by a large black-patched casque.", "Near Threatened"),
    ("Painted Stork", "Mycteria leucocephala", "Ciconiidae", "India", "Large", "White,Red/Orange,Yellow,Black", "Wetland & Water", "Dagger / Fish", "Silent except bill-clattering at nests", "Tall white stork with rose-pink tertial wing feathers, black breast-band, bare yellow-orange face, and decurved yellow bill.", "Near Threatened"),
    ("Black-headed Ibis", "Threskiornis melanocephalus", "Threskiornithidae", "India", "Large", "White,Black", "Wetland & Water", "Curved / Nectar", "Usually silent; grunts at colony", "All-white body contrasting with a bare matte-black head and neck and a long downward-curved black bill.", "Near Threatened"),
    ("Little Cormorant", "Microcarbo niger", "Phalacrocoracidae", "India", "Medium", "Black", "Wetland & Water", "Hooked / Raptor", "Low croaks at breeding colonies", "All-black diving waterbird with short stubby bill and snake-like neck; often perches with wings spread wide to dry.", "Least Concern"),
    ("Indian Spot-billed Duck", "Anas poecilorhyncha", "Anatidae", "India", "Medium", "Brown,Black,Yellow,Red/Orange", "Wetland & Water", "Flat / Water", "Female quack; male soft whistle", "Scaly brown-and-buff dabbling duck with a bright yellow tip on its black bill, red spots at bill base, and green-blue wing speculum.", "Least Concern"),
    ("Sarus Crane", "Antigone antigone", "Gruidae", "India", "Large", "Grey,Red/Orange", "Wetland & Water", "Dagger / Fish", "Loud trumpeting duets audible kilometers away", "World's tallest flying bird; pale grey plumage with a stark bare crimson-red head and upper neck, and long red legs.", "Vulnerable"),
    ("Greater Flamingo", "Phoenicopterus roseus", "Phoenicopteridae", "India & Global", "Large", "White,Red/Orange,Black", "Wetland & Water", "Curved / Nectar", "Goose-like honking 'ka-haank'", "Tallest flamingo; pale pinkish-white body, crimson-and-black wings visible in flight, and sharply bent pink-and-black filter bill.", "Least Concern"),
    ("Peregrine Falcon", "Falco peregrinus", "Falconidae", "India & Global", "Medium", "Grey,Black,White", "Raptor & Sky", "Hooked / Raptor", "Harsh rapid 'kak-kak-kak'", "Fastest animal on Earth; slate-blue back, barred white belly, and bold black 'moustache' sideburns; pointed swept wings.", "Least Concern"),
    ("Common Raven", "Corvus corax", "Corvidae", "Global", "Large", "Black", "Forest & Woodland", "Hooked / Fruit", "Deep resonant croaking 'gronk-gronk'", "Massive all-black corvid with shaggy throat hackles, heavy thick bill, and wedge-shaped tail in flight.", "Least Concern"),
    ("Bald Eagle", "Haliaeetus leucocephalus", "Accipitridae", "Global", "Large", "Brown,White,Yellow", "Raptor & Sky", "Hooked / Raptor", "Surprisingly high-pitched chattering whistle", "Unmistakable dark chocolate-brown body with pure white head and tail, massive yellow hooked bill, and broad flat soaring wings.", "Least Concern"),
    ("Barn Swallow", "Hirundo rustica", "Hirundinidae", "India & Global", "Tiny", "Blue,Red/Orange,White", "Grassland & Open", "Slender / Insect", "Cheerful rapid twittering warble", "Glossy steel-blue upperparts, chestnut-red throat and forehead, pale underparts, and long deeply forked 'swallow-tail' streamers.", "Least Concern"),
    ("European Robin", "Erithacus rubecula", "Muscicapidae", "Global", "Tiny", "Brown,Red/Orange,White", "Garden & Urban", "Slender / Insect", "Liquid warbling song year-round", "Plump olive-brown songbird with a bright orange-red face and breast edged in soft blue-grey.", "Least Concern"),
    ("Snowy Owl", "Bubo scandiacus", "Strigidae", "Global", "Large", "White,Black,Yellow", "Grassland & Open", "Hooked / Raptor", "Deep booming bark near nest", "Large white Arctic owl; males become nearly pure snow-white, while females and juveniles show crisp dark barring; golden eyes.", "Vulnerable"),
    ("Atlantic Puffin", "Fratercula arctica", "Alcidae", "Global", "Small", "Black,White,Red/Orange", "Wetland & Water", "Dagger / Fish", "Low purring groan in burrows", "Tuxedo black-and-white seabird with pale grey cheeks, orange webbed feet, and a huge triangular orange-red-and-yellow striped bill.", "Vulnerable"),
    ("Scarlet Macaw", "Ara macao", "Psittacidae", "Global", "Large", "Red/Orange,Yellow,Blue", "Forest & Woodland", "Hooked / Fruit", "Ear-splitting raucous squawk", "Brilliant scarlet-red body with bright canary-yellow upper wing coverts, cobalt-blue flight feathers, and bare white facial patch.", "Least Concern"),
    ("Ruby-throated Hummingbird", "Archilochus colubris", "Trochilidae", "Global", "Tiny", "Green,Red/Orange,White", "Garden & Urban", "Curved / Nectar", "High squeaky chips and rapid wing hum", "Iridescent emerald-green back, white underparts, needle-thin bill; male has a glowing ruby-red throat gorget.", "Least Concern"),
    ("King Penguin", "Aptenodytes patagonicus", "Spheniscidae", "Global", "Large", "Black,White,Yellow,Red/Orange", "Wetland & Water", "Dagger / Fish", "Trumpeting bray", "Second-largest penguin; silvery-grey back, black head, bright orange-gold ear patches and upper breast shading to white.", "Least Concern"),
    ("Toco Toucan", "Ramphastos toco", "Ramphastidae", "Global", "Large", "Black,White,Red/Orange,Yellow", "Forest & Woodland", "Hooked / Fruit", "Deep frog-like croaking 'grrrk'", "Jet-black body with crisp white throat, blue eye-ring, and enormous lightweight bright orange bill tipped with a black oval.", "Least Concern"),
    ("Malabar Whistling Thrush", "Myophonus horsfieldii", "Muscicapidae", "India", "Medium", "Blue,Black", "Forest & Woodland", "Slender / Insect", "Human-like meandering musical whistle ('Whistling Schoolboy')", "Velvety black body highlighted with shimmering cobalt-blue shoulders, forehead, and wing edges; loves shaded forest streams.", "Least Concern"),
    ("Verditer Flycatcher", "Eumyias thalassinus", "Muscicapidae", "India", "Tiny", "Blue", "Forest & Woodland", "Slender / Insect", "Sweet rising-and-falling jingling warble", "Entirely glowing copper-sulphate turquoise-blue with a neat black mask between eye and bill.", "Least Concern"),
    ("Orange-headed Thrush", "Geokichla citrina", "Turdidae", "India", "Small", "Red/Orange,Grey,White", "Forest & Woodland", "Slender / Insect", "Rich melodic whistling phrases at dusk", "Bright marmalade-orange head and underparts paired with slate-blue-grey wings and back; crisp white wing-bar.", "Least Concern"),
    ("Black-hooded Oriole", "Oriolus xanthornus", "Oriolidae", "India", "Small", "Yellow,Black", "Forest & Woodland", "Slender / Insect", "Liquid flute-like 'kwaak-yoo'", "Brilliant golden-yellow body with an entire jet-black head, throat, and upper breast, plus pink bill and crimson eye.", "Least Concern"),
    ("Paradise Flycatcher", "Terpsiphone paradisi", "Monarchidae", "India", "Medium", "White,Red/Orange,Black", "Forest & Woodland", "Slender / Insect", "Sharp nasal 'zweet' and soft warble", "Black crested head and blue eye-ring; females and young males are rufous-chestnut, while older males turn pure snow-white with foot-long ribbon tail streamers.", "Least Concern"),
    ("Tickell's Blue Flycatcher", "Cyornis tickelliae", "Muscicapidae", "India", "Tiny", "Blue,Red/Orange,White", "Forest & Woodland", "Slender / Insect", "Metallic cascading trill", "Deep sky-blue upperparts, warm tangerine-orange throat and breast fading cleanly to white on the lower belly.", "Least Concern"),
    ("Purple-rumped Sunbird", "Leptocoma zeylonica", "Nectariniidae", "India", "Tiny", "Yellow,Red/Orange,Iridescent,White", "Garden & Urban", "Curved / Nectar", "High metallic 'tsit-tsit'", "Male has iridescent green crown, maroon back, purple throat and rump, and bright lemon-yellow belly; female has pale grey throat.", "Least Concern"),
    ("Magpie Goose", "Anseranas semipalmata", "Anseranatidae", "Global", "Large", "Black,White", "Wetland & Water", "Flat / Water", "Loud nasal honking", "Distinctive pied black-and-white waterbird with long yellowish-orange legs and a prominent knob on the crown.", "Least Concern"),
    ("Great Blue Heron", "Ardea herodias", "Ardeidae", "Global", "Large", "Blue,Grey,White,Black", "Wetland & Water", "Dagger / Fish", "Deep harsh croak 'frahnk'", "Huge slate-blue-grey heron with white face, black crown stripe extending into plumes, and dagger-like yellow-orange bill.", "Least Concern"),
    ("Common Kestrel", "Falco tinnunculus", "Falconidae", "India & Global", "Medium", "Brown,Grey,Black", "Raptor & Sky", "Hooked / Raptor", "Shrill repeated 'kee-kee-kee'", "Chestnut-brown back spotted black; male has blue-grey head and grey tail with a single broad black tip; famous for hovering into the wind.", "Least Concern"),
    ("Indian Pitta", "Pitta brachyura", "Pittidae", "India", "Small", "Green,Blue,Yellow,Red/Orange,White", "Forest & Woodland", "Slender / Insect", "Loud clear two-note whistle 'whee-tew' at dawn", "Jewel-like 'Navrang' (nine-coloured) ground bird: green back, turquoise shoulder patch, buff belly, crimson vent, and black-and-white striped head.", "Least Concern"),
    ("Crested Serpent Eagle", "Spilornis cheela", "Accipitridae", "India", "Large", "Brown,Black,White,Yellow", "Forest & Woodland", "Hooked / Raptor", "High ringing three-note 'kluee-wip-wip' while soaring", "Dark chocolate-brown eagle with white-spotted belly, bright yellow cere/lore, bushy black-and-white nape crest, and broad white tail-band.", "Least Concern"),
    ("Black-winged Kite", "Elanus caeruleus", "Accipitridae", "India & Global", "Medium", "White,Grey,Black,Red/Orange", "Grassland & Open", "Hooked / Raptor", "Soft whistling 'gree-er'", "Compact owl-faced raptor: snowy white below, pale gull-grey above, striking black shoulder patches, and piercing ruby-red eyes; hovers like a kestrel.", "Least Concern"),
    ("Eurasian Collared Dove", "Streptopelia decaocto", "Columbidae", "India & Global", "Medium", "Grey,Brown,Black", "Grassland & Open", "Conical / Seed", "Monotonous three-syllable 'coo-COOO-cuk'", "Pale sandy-grey dove with a neat narrow black half-collar edged in white around the back of the neck.", "Least Concern"),
    ("Purple Heron", "Ardea purpurea", "Ardeidae", "India & Global", "Large", "Grey,Brown,Red/Orange,Black", "Wetland & Water", "Dagger / Fish", "Harsh 'frarnk' croak", "Slender, snake-necked reed heron with slate-grey wings, chestnut neck striped in black, and dark rufous-purple flanks.", "Least Concern"),
    ("Bronze-winged Jacana", "Metopidius indicus", "Jacanidae", "India", "Medium", "Green,Black,Blue,Iridescent", "Wetland & Water", "Slender / Insect", "Wheezy piping 'seek-seek-seek'", "Metallic bronze-green wings contrasting with glossy black neck and belly, bright white eyebrow, and extraordinarily long toes for walking on lily pads.", "Least Concern"),
    ("Pheasant-tailed Jacana", "Hydrophasianus chirurgus", "Jacanidae", "India", "Medium", "White,Brown,Yellow,Black", "Wetland & Water", "Slender / Insect", "Nasal mewing 'mew-on'", "Breeding bird wears a snow-white head, golden-yellow hindneck, chocolate body, and sweeping pheasant-like arched black tail.", "Least Concern"),
    ("Woolly-necked Stork", "Ciconia episcopus", "Ciconiidae", "India", "Large", "Black,White", "Wetland & Water", "Dagger / Fish", "Mostly silent", "Glossy black stork with iridescent green-purple sheen, stark white 'woolly' feathered neck, and a black skullcap.", "Near Threatened"),
    ("River Tern", "Sterna aurantia", "Laridae", "India", "Medium", "Grey,White,Black,Yellow", "Wetland & Water", "Dagger / Fish", "Sharp 'kyerr' tern call", "Graceful freshwater tern with pearl-grey wings, deep forked tail, bright yellow bill, and glossy jet-black cap in breeding plumage.", "Vulnerable"),
    ("Yellow-wattled Lapwing", "Vanellus malabaricus", "Charadriidae", "India", "Medium", "Brown,Black,Yellow,White", "Grassland & Open", "Slender / Insect", "Sharp plaintive 'twee-it'", "Sandy-brown dryland plover with a crisp black cap bordered in white, bright lemon-yellow facial wattles, and yellow legs.", "Least Concern"),
    ("Long-tailed Shrike", "Lanius schach", "Laniidae", "India", "Small", "Black,Brown,White,Red/Orange", "Grassland & Open", "Hooked / Raptor", "Harsh scolding chatter plus mimicry", "Bold bandit-masked songbird with grey crown, rufous back and flanks, white throat, and a long graduated black tail.", "Least Concern"),
    ("Bay-backed Shrike", "Lanius vittatus", "Laniidae", "India", "Small", "Black,White,Brown,Grey", "Grassland & Open", "Hooked / Raptor", "Harsh churring notes", "Neat shrike with broad black mask, pale grey crown, rich maroon-chestnut mantle, and crisp white rump.", "Least Concern"),
    ("Pied Bushchat", "Saxicola caprata", "Muscicapidae", "India", "Tiny", "Black,White,Brown", "Grassland & Open", "Slender / Insect", "Clear whistling song from bush tops", "Male is entirely jet-black except for a bold white wing-patch and white rump; female is warm earthy brown with a rufous rump.", "Least Concern"),
    ("Indian Silverbill", "Euodice malabarica", "Estrildidae", "India", "Tiny", "Brown,White,Black", "Grassland & Open", "Conical / Seed", "Soft metallic 'cheep-cheep'", "Warm sandy-brown munia with pale buff belly, crisp white rump, pointed black tail, and a chunky silvery-grey conical bill.", "Least Concern"),
    ("Chestnut-tailed Starling", "Sturnia malabarica", "Sturnidae", "India", "Small", "Grey,Red/Orange,White", "Forest & Woodland", "Slender / Insect", "Musical chattering whistles", "Silvery-grey back, pale streaked head, warm cinnamon-rufous belly and outer tail feathers, and a yellow-tipped blue bill.", "Least Concern"),
    ("Brahminy Starling", "Sturnia pagodarum", "Sturnidae", "India", "Small", "Brown,Black,Yellow", "Garden & Urban", "Slender / Insect", "Pleasant warbling chatter", "Warm buff-orange body, grey wings, glossy black crest trailing down the nape, and yellow-tipped blue bill.", "Least Concern"),
    ("Rosy Starling", "Pastor roseus", "Sturnidae", "India & Global", "Small", "Red/Orange,Black", "Grassland & Open", "Slender / Insect", "Noisy communal roost chatter", "Winter visitor in huge swirling murmurations; breeding adult has pastel rose-pink body contrasting with glossy black head, wings, and tail.", "Least Concern"),
    ("Asian Paradise-Flycatcher", "Terpsiphone paradisi", "Monarchidae", "India", "Medium", "White,Black,Blue", "Forest & Woodland", "Slender / Insect", "Sharp 'zweet'", "Adult male in white morph trails foot-long white ribbon tail streamers below a glossy black crested head.", "Least Concern"),
    ("Malabar Trogon", "Harpactes fasciatus", "Trogonidae", "India", "Medium", "Red/Orange,Black,White", "Forest & Woodland", "Hooked / Fruit", "Low cat-like mewing", "Shy rainforest bird; male has black head, white breast-band, and dazzling crimson belly; female is warm ochre-brown.", "Least Concern"),
    ("Flame-throated Bulbul", "Rubigula gularis", "Pycnonotidae", "India", "Small", "Yellow,Black,Red/Orange", "Forest & Woodland", "Slender / Insect", "Bubbly cheerful whistle", "State bird of Goa; olive-green upperparts, bright yellow belly, glossy black crestless head, white eye, and glowing ruby-red throat.", "Least Concern"),
    ("Blue Rock Thrush", "Monticola solitarius", "Muscicapidae", "India & Global", "Small", "Blue,Grey,Brown", "Grassland & Open", "Slender / Insect", "Clear melancholic flute phrases", "Male in breeding plumage is entirely deep dusty cobalt-blue; favours rocky cliffs, forts, and stone rooftops in winter.", "Least Concern"),
    ("Indian Courser", "Cursorius coromandelicus", "Glareolidae", "India", "Small", "Brown,Black,Red/Orange,White", "Grassland & Open", "Slender / Insect", "Low 'gwaat' on takeoff", "Long-legged dry-plains runner with chestnut crown, bold black-and-white eye-stripe, rufous breast, and curved black bill.", "Least Concern"),
    ("Eurasian Spoonbill", "Platalea leucorodia", "Threskiornithidae", "India & Global", "Large", "White,Yellow,Black", "Wetland & Water", "Flat / Water", "Generally silent", "Tall all-white wading bird instantly identified by its long flat black bill flared into a yellow-tipped spoon for sweeping shallows.", "Least Concern"),
    ("Demoiselle Crane", "Grus virgo", "Gruidae", "India & Global", "Large", "Grey,Black,White", "Wetland & Water", "Dagger / Fish", "High musical trumpeting", "Smallest crane; blue-grey body, black neck plumes, and long sweeping white ear-tufts behind red eyes; winters in huge flocks in Gujarat/Rajasthan.", "Least Concern"),
    ("Bar-headed Goose", "Anser indicus", "Anatidae", "India", "Large", "Grey,White,Black", "Wetland & Water", "Flat / Water", "Deep nasal honking", "Pale grey-and-white goose with two bold black bars across the back of its white head; famous for migrating straight over the Himalayas.", "Least Concern"),
    ("Ruddy Shelduck", "Tadorna ferruginea", "Anatidae", "India & Global", "Large", "Red/Orange,White,Black", "Wetland & Water", "Flat / Water", "Loud resonant 'aang-aang' honk", "Rich golden-orange duck with pale cream head, black bill and tail, and white wing-patch visible in flight ('Brahminy Duck').", "Least Concern"),
    ("Northern Pintail", "Anas acuta", "Anatidae", "India & Global", "Medium", "Brown,White,Grey", "Wetland & Water", "Flat / Water", "Soft flutey whistle (male)", "Sleek winter duck; male has chocolate-brown head, crisp white stripe running up the neck, and needle-sharp long central tail feathers.", "Least Concern"),
    ("Osprey", "Pandion haliaetus", "Pandionidae", "India & Global", "Large", "Brown,White,Black", "Wetland & Water", "Hooked / Raptor", "Sharp whistling 'cheep-cheep'", "Fish-eating hawk with dark brown back, white belly, white crown with bold dark eye-stripe, and bent M-shaped wings in flight.", "Least Concern"),
    ("Great Horned Owl", "Bubo virginianus", "Strigidae", "Global", "Large", "Brown,White,Yellow", "Forest & Woodland", "Hooked / Raptor", "Deep resonant 'hoo-h'HOO-hoo-hoo'", "Powerful mottled-brown owl with prominent ear tufts, white throat bib, and piercing golden-yellow eyes.", "Least Concern"),
    ("Blue Jay", "Cyanocitta cristata", "Corvidae", "Global", "Small", "Blue,White,Black", "Forest & Woodland", "Conical / Seed", "Loud raucous 'jay-jay' and hawk mimicry", "Crested North American songbird with bright cobalt-blue back and crest, crisp white underparts, and black necklace.", "Least Concern"),
    ("Northern Cardinal", "Cardinalis cardinalis", "Cardinalidae", "Global", "Small", "Red/Orange,Black", "Garden & Urban", "Conical / Seed", "Clear ringing 'cheer-cheer-cheer'", "Male is unmistakable brilliant crimson-red with a pointed crest, black face mask, and stout orange-red seed bill.", "Least Concern"),
    ("Belted Kingfisher", "Megaceryle alcyon", "Alcedinidae", "Global", "Medium", "Blue,White,Red/Orange", "Wetland & Water", "Dagger / Fish", "Loud dry mechanical rattle", "Shaggy slate-blue crest, white collar, blue breast-band; female sports an extra chestnut belly-band.", "Least Concern"),
    ("Superb Fairy-wren", "Malurus cyaneus", "Maluridae", "Global", "Tiny", "Blue,Black,Brown", "Garden & Urban", "Slender / Insect", "Rapid cascading reel", "Breeding male glows electric sapphire-blue on crown, cheeks, and back against velvety black and white.", "Least Concern"),
]

RIDDLES = [
    ("I speak without a mouth and hear without ears. I have no body, but I come alive with wind. What am I?", "An echo", "Classic"),
    ("The more of this there is, the less you see. What is it?", "Darkness", "Classic"),
    ("I have cities, but no houses. I have mountains, but no trees. I have water, but no fish. What am I?", "A map", "Classic"),
    ("What has keys that open no locks, space but no room, and allows you to enter, yet never go inside?", "A keyboard", "Tech"),
    ("I am not alive, but I grow; I don't have lungs, but I need air; I don't have a mouth, but water kills me. What am I?", "Fire", "Classic"),
    ("What can travel all around the world without ever leaving its corner?", "A postage stamp", "Classic"),
    ("I shave every day, yet my beard stays the exact same length. Who am I?", "A barber", "Wordplay"),
    ("Forward I am heavy, backward I am not. What am I?", "The word 'ton'", "Wordplay"),
    ("What has one eye, but cannot see?", "A needle", "Classic"),
    ("The person who makes it sells it. The person who buys it never uses it. The person who uses it never knows they're using it. What is it?", "A coffin", "Dark"),
    ("What gets wetter the more it dries?", "A towel", "Classic"),
    ("I have branches, but no fruit, trunk, or leaves. What am I?", "A bank", "Wordplay"),
    ("What can you break, even if you never pick it up or touch it?", "A promise", "Classic"),
    ("What goes up but never comes down?", "Your age", "Classic"),
    ("I have a neck without a head, two arms without hands, and a body without legs. What am I?", "A shirt", "Classic"),
    ("What has 13 hearts, but no other organs?", "A deck of playing cards", "Clever"),
    ("If two's company, and three's a crowd, what are four and five?", "Nine", "Math"),
    ("What disappears as soon as you say its name?", "Silence", "Classic"),
    ("I am taken from a mine and shut up in a wooden case, from which I am never released, yet I am used by almost every person. What am I?", "Pencil lead (graphite)", "Classic"),
    ("What word is spelled incorrectly in every single dictionary?", "Incorrectly", "Wordplay"),
    ("A man pushes his car to a hotel and tells the owner he's bankrupt. Why?", "He's playing Monopoly", "Lateral"),
    ("What belongs to you, yet other people use it far more than you do?", "Your name", "Classic"),
    ("I have teeth that cannot bite. What am I?", "A comb", "Classic"),
    ("What begins with T, ends with T, and has T in it?", "A teapot", "Wordplay"),
    ("You measure my life in hours and I serve you by expiring. I'm quick when I'm thin and slow when I'm fat. The wind is my enemy. What am I?", "A candle", "Classic"),
    ("What has four wheels and flies?", "A rubbish lorry (garbage truck)", "Wordplay"),
    ("What is always in front of you but can't be seen?", "The future", "Classic"),
    ("If you drop me I'm sure to crack, but give me a smile and I'll always smile back. What am I?", "A mirror", "Classic"),
    ("What kind of band never plays music?", "A rubber band", "Wordplay"),
    ("What can fill a room but takes up no space?", "Light", "Classic"),
    ("I have hands, but I cannot clap. What am I?", "A clock", "Classic"),
    ("What has a head and a tail, but no body?", "A coin", "Classic"),
    ("The more you take, the more you leave behind. What are they?", "Footsteps", "Classic"),
    ("What five-letter word becomes shorter when you add two letters to it?", "Short", "Wordplay"),
    ("What runs around the whole garden without moving?", "A fence", "Classic"),
    ("I'm tall when I'm young, and I'm short when I'm old. What am I?", "A candle", "Classic"),
    ("What has many rings, yet no fingers?", "A telephone (or a tree trunk)", "Wordplay"),
    ("What building has the most stories?", "A library", "Wordplay"),
    ("What has words, but never speaks?", "A book", "Classic"),
    ("How can a man go eight days without sleep?", "He sleeps at night", "Lateral"),
    ("A doctor and a bus driver are both in love with the same woman, Sarah. The bus driver had to go on a long trip that would last a week. Before he left, he gave Sarah seven apples. Why?", "An apple a day keeps the doctor away", "Lateral"),
    ("What is black when it's clean and white when it's dirty?", "A chalkboard", "Classic"),
    ("What can you catch, but never throw?", "A cold", "Wordplay"),
    ("What has legs, but doesn't walk?", "A table", "Classic"),
    ("What goes through cities and fields, but never moves?", "A road", "Classic"),
    ("Where does today come before yesterday?", "In a dictionary", "Wordplay"),
    ("What kind of coat is best put on wet?", "A coat of paint", "Wordplay"),
    ("What has an ear, yet cannot hear?", "An ear of corn", "Wordplay"),
    ("Why do programmers confuse Halloween and Christmas?", "Because Oct 31 == Dec 25", "Tech"),
    ("I have 64 squares, two armies, and no blood is ever shed. What am I?", "A chessboard", "Classic"),
]

def clean_text(s):
    if not s:
        return ""
    return re.sub(r"\s+", " ", str(s)).strip()


def normalize_joke_cat(raw_cat, body):
    c = (raw_cat or "").lower()
    b = (body or "").lower()
    if "one" in c or len(body) < 120:
        if any(k in b for k in ("programmer", "code", "bug", "sql", "linux", "server", "python", "java", "git")):
            return "Tech & Dev"
        if "one" in c:
            return "One-Liner"
    if any(k in b for k in ("programmer", "code", "bug", "sql", "linux", "server", "python", "javascript", "git")):
        return "Tech & Dev"
    if "pun" in c:
        return "Pun"
    if "knock" in c:
        return "Knock-Knock"
    if "dark" in c or "yo mama" in c or "insult" in c:
        return "Dark & Dry"
    if "clean" in c or "kid" in c or "animal" in c:
        return "Lighthearted"
    return "General"


def main():
    os.makedirs(DATA_DIR, exist_ok=True)
    if os.path.exists(DB_PATH):
        os.remove(DB_PATH)

    conn = sqlite3.connect(DB_PATH)
    cur = conn.cursor()

    cur.executescript("""
        CREATE TABLE birds (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            common_name TEXT NOT NULL,
            scientific_name TEXT NOT NULL,
            family TEXT NOT NULL,
            region TEXT NOT NULL,
            size TEXT NOT NULL,
            colors TEXT NOT NULL,
            habitat TEXT NOT NULL,
            beak TEXT NOT NULL,
            call_desc TEXT NOT NULL,
            field_marks TEXT NOT NULL,
            conservation TEXT NOT NULL,
            image_url TEXT NOT NULL DEFAULT '',
            marathi_name TEXT NOT NULL DEFAULT '',
            hindi_name TEXT NOT NULL DEFAULT ''
        );

        CREATE TABLE movies (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            year INTEGER,
            genre TEXT NOT NULL,
            director TEXT NOT NULL,
            cast_list TEXT NOT NULL,
            rating REAL,
            rt_rating INTEGER,
            runtime INTEGER,
            mpaa TEXT NOT NULL,
            overview TEXT NOT NULL
        );

        CREATE TABLE jokes_riddles (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            kind TEXT NOT NULL,
            category TEXT NOT NULL,
            title TEXT NOT NULL,
            prompt TEXT NOT NULL,
            answer TEXT NOT NULL
        );

        CREATE TABLE facts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            category TEXT NOT NULL,
            fact TEXT NOT NULL
        );

        CREATE INDEX idx_birds_region ON birds(region);
        CREATE INDEX idx_birds_size ON birds(size);
        CREATE INDEX idx_birds_habitat ON birds(habitat);
        CREATE INDEX idx_movies_title ON movies(title);
        CREATE INDEX idx_movies_year ON movies(year);
        CREATE INDEX idx_movies_genre ON movies(genre);
        CREATE INDEX idx_jokes_kind ON jokes_riddles(kind);
        CREATE INDEX idx_jokes_cat ON jokes_riddles(category);
        CREATE INDEX idx_facts_cat ON facts(category);
    """)

    # 1. Birds
    bird_rows = []
    for row in BIRDS:
        mr, hi = BIRD_I18N.get(row[0], ("", ""))
        bird_rows.append((*row, mr, hi))
    cur.executemany(
        "INSERT INTO birds (common_name, scientific_name, family, region, size, colors, habitat, beak, call_desc, field_marks, conservation, marathi_name, hindi_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        bird_rows,
    )

    # 2. Movies (merge Vega + Wikipedia 2000s/2010s/2020s + Bollywood)
    seen_movies = {}
    vega_path = os.path.join(BUILD_DIR, "movies_vega.json")
    if os.path.exists(vega_path):
        for m in json.load(open(vega_path, "r", encoding="utf-8")):
            title = clean_text(m.get("Title"))
            if not title:
                continue
            rdate = str(m.get("Release Date") or "")
            yr_m = re.search(r"(\d{4})", rdate)
            year = int(yr_m.group(1)) if yr_m else None
            key = (title.lower(), year)
            seen_movies[key] = {
                "title": title,
                "year": year,
                "genre": clean_text(m.get("Major Genre")) or "Drama",
                "director": clean_text(m.get("Director")) or "",
                "cast_list": "",
                "rating": m.get("IMDB Rating"),
                "rt_rating": m.get("Rotten Tomatoes Rating"),
                "runtime": m.get("Running Time min"),
                "mpaa": clean_text(m.get("MPAA Rating")) or "",
                "overview": "",
            }

    for fn in ("movies_2000s.json", "movies_wiki_2010s.json", "movies_wiki_2020s.json"):
        p = os.path.join(BUILD_DIR, fn)
        if not os.path.exists(p):
            continue
        for m in json.load(open(p, "r", encoding="utf-8")):
            title = clean_text(m.get("title"))
            if not title:
                continue
            year = m.get("year")
            key = (title.lower(), year)
            genres = ", ".join(m.get("genres") or []) or "Drama"
            cast = ", ".join((m.get("cast") or [])[:6])
            extract = clean_text(m.get("extract"))
            if key in seen_movies:
                if not seen_movies[key]["overview"]:
                    seen_movies[key]["overview"] = extract
                if not seen_movies[key]["cast_list"]:
                    seen_movies[key]["cast_list"] = cast
                if genres and seen_movies[key]["genre"] == "Drama":
                    seen_movies[key]["genre"] = genres
            else:
                seen_movies[key] = {
                    "title": title,
                    "year": year,
                    "genre": genres,
                    "director": "",
                    "cast_list": cast,
                    "rating": None,
                    "rt_rating": None,
                    "runtime": None,
                    "mpaa": "",
                    "overview": extract,
                }

    for title, year, genre, director, cast_list, rating, runtime, overview in BOLLYWOOD_MOVIES:
        key = (title.lower(), year)
        seen_movies[key] = {
            "title": title,
            "year": year,
            "genre": genre,
            "director": director,
            "cast_list": cast_list,
            "rating": rating,
            "rt_rating": None,
            "runtime": runtime,
            "mpaa": "",
            "overview": overview,
        }

    movie_rows = [
        (
            v["title"],
            v["year"],
            v["genre"],
            v["director"],
            v["cast_list"],
            v["rating"],
            v["rt_rating"],
            v["runtime"],
            v["mpaa"],
            v["overview"],
        )
        for v in seen_movies.values()
    ]
    cur.executemany(
        "INSERT INTO movies (title, year, genre, director, cast_list, rating, rt_rating, runtime, mpaa, overview) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        movie_rows,
    )

    # 3. Jokes & Riddles
    seen_jokes = set()
    joke_rows = []
    for fn in ("jokes_wocka.json", "jokes_stupid.json"):
        p = os.path.join(BUILD_DIR, fn)
        if not os.path.exists(p):
            continue
        for j in json.load(open(p, "r", encoding="utf-8")):
            body = clean_text(j.get("body"))
            if not body or len(body) < 15 or len(body) > 900:
                continue
            sig = body[:100].lower()
            if sig in seen_jokes:
                continue
            seen_jokes.add(sig)
            title = clean_text(j.get("title"))
            cat = normalize_joke_cat(j.get("category"), body)
            joke_rows.append(("joke", cat, title, body, ""))

    for q, a, cat in RIDDLES:
        joke_rows.append(("riddle", cat, "", q, a))

    cur.executemany(
        "INSERT INTO jokes_riddles (kind, category, title, prompt, answer) VALUES (?, ?, ?, ?, ?)",
        joke_rows,
    )

    # 4. Facts
    cur.executemany(
        "INSERT INTO facts (category, fact) VALUES (?, ?)",
        FACTS,
    )

    conn.commit()
    counts = {
        t: cur.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
        for t in ("birds", "movies", "jokes_riddles", "facts")
    }
    conn.close()
    size_mb = os.path.getsize(DB_PATH) / (1024 * 1024)
    print(f"Built {DB_PATH} ({size_mb:.2f} MB): {counts}")


if __name__ == "__main__":
    main()
