// Turns what somebody wrote or said, in Telugu, Hindi, Urdu or English and in any script, into facts that can be compared.
// It needs no model and no internet. When Gemma has read a report, its English translation is read as well.
import { sound } from "../places.ts";

// ---------- One alphabet ----------
// Devanagari and Telugu keep their letters in the same order, so one table serves both.
const LETTERS: Record<number, string> = { 0x15: "k", 0x16: "kh", 0x17: "g", 0x18: "gh", 0x19: "n", 0x1a: "ch", 0x1b: "ch", 0x1c: "j", 0x1d: "jh", 0x1e: "n", 0x1f: "t", 0x20: "th", 0x21: "d", 0x22: "dh", 0x23: "n", 0x24: "t", 0x25: "th", 0x26: "d", 0x27: "dh", 0x28: "n", 0x29: "n",
  0x2a: "p", 0x2b: "ph", 0x2c: "b", 0x2d: "bh", 0x2e: "m", 0x2f: "y", 0x30: "r", 0x31: "r", 0x32: "l", 0x33: "l", 0x34: "l", 0x35: "v", 0x36: "sh", 0x37: "sh", 0x38: "s", 0x39: "h", 0x58: "k", 0x59: "kh", 0x5a: "g", 0x5b: "z", 0x5c: "d", 0x5d: "dh", 0x5e: "f", 0x5f: "y" };
const ALONE: Record<number, string> = { 0x05: "a", 0x06: "aa", 0x07: "i", 0x08: "ii", 0x09: "u", 0x0a: "uu", 0x0b: "ri", 0x0d: "e", 0x0e: "e", 0x0f: "e", 0x10: "ai", 0x11: "o", 0x12: "o", 0x13: "o", 0x14: "au", 0x01: "n", 0x02: "n", 0x03: "h" };
const SIGNS: Record<number, string> = { 0x3e: "aa", 0x3f: "i", 0x40: "ii", 0x41: "u", 0x42: "uu", 0x43: "ri", 0x45: "e", 0x46: "e", 0x47: "e", 0x48: "ai", 0x49: "o", 0x4a: "o", 0x4b: "o", 0x4c: "au", 0x4d: "" };
const URDU: Record<string, string> = { ا: "a", آ: "aa", ب: "b", پ: "p", ت: "t", ٹ: "t", ث: "s", ج: "j", چ: "ch", ح: "h", خ: "kh", د: "d", ڈ: "d", ذ: "z", ر: "r", ڑ: "d", ز: "z", ژ: "z", س: "s", ش: "sh", ص: "s", ض: "z", ط: "t", ظ: "z", ع: "", غ: "g", ف: "f", ق: "k", ک: "k", گ: "g", ل: "l", م: "m", ن: "n", ں: "n", و: "o", ہ: "h", ھ: "h", ء: "", ی: "i", ے: "e", ئ: "i", ك: "k", ي: "i", ه: "h" };
export function latin(text: string): string {
  let out = "", open = false; // open: a consonant still carries its own short "a"
  for (const c of text.normalize("NFC").replace(/[\u200c\u200d]/g, "")) {
    const p = c.codePointAt(0)!, i = (p >= 0x900 && p <= 0x97f) || (p >= 0xc00 && p <= 0xc7f) ? p & 0x7f : -1;
    if (i === 0x3c) continue;
    if (i in SIGNS) { out += SIGNS[i]; open = false; continue; }
    if (open) { out += "a"; open = false; }
    if (i in LETTERS) { out += LETTERS[i]; open = true; }
    else if (i in ALONE) out += ALONE[i];
    else if (i >= 0x66 && i <= 0x6f) out += i - 0x66;
    else out += URDU[c] ?? c;
  }
  return out;
}

// ---------- Things people mention ----------
// Each line: what it is, then how it starts in English, Hindi, Telugu and Urdu. "$" ends the word.
const LIST = `
roof: roof|terrace|chhat|chath|chat$|छत|meda$|medapai|meda mee?da|midde|daba$|dabba mee?da|మేడ|మిద్దె|డాబా|పైకప్పు|టెర్రస్|छज्ज|چھت
upstairs: upstair|upper floor|upar|oopar|ऊपर|उपर|paina|పైన|పై అంతస్|پر والی
ground: ground floor|neeche|niche|नीचे|kinda$|కింద|క్రింద|نیچے
basement: basement|cellar|sellar|तहखान|बेसमेंट|సెల్లార్|బేస్‌మెంట్|బేస్మెంట్
vehicle: car$|cars$|gaadi|gadi$|kaaru|कार$|गाड़ी|గాడి|కారు|కార్|گاڑی
bus: bus$|buses|busulo|बस$|బస్సు|బస్$|بس$
auto: auto|rickshaw|ऑटो|रिक्श|ఆటో|రిక్షా|آٹو
truck: truck|lorry|van$|tempo|ट्रक|लॉरी|లారీ|ట్రక్|వ్యాన్
tree: tree|ped$|ped par|पेड़|पेड|chettu|చెట్టు|درخت
baby: baby|babies|infant|newborn|new born|toddler|months? old|month-old|nannhi|nanha|नन्ह|नवजात|शिशु|दूधपीत|महीने क|mahine k|pasi|పసి|నెలల|nelala|చంటి|chanti
child: child|kid$|kids|bachch|bacch|bache$|bacha$|बच्च|बेटी|बेटा|pilla|పిల్ల|పాప|బాబు|చిన్నార|بچ
old: old man|old woman|old lady|old people|old couple|old father|old mother|elder|aged|grand|dadi$|dadaji|dada ji|nani$|nana ji|budh|boodh|buzurg|बूढ़|बुढ|बुजुर्ग|बुज़ुर्ग|दादी|दादा|नानी|musali|vruddh|vriddh|ముసలి|వృద్ధ|avva$|అవ్వ|తాత|taata|thatha|tatayya|ammamma|అమ్మమ్మ|నానమ్మ|nanamma|بوڑھ|بزرگ|دادی|نانی
pregnant: pregnan|expecting|garbhv|garbhav|garbhini|garbini|गर्भव|పేగ|గర్భ|pet se|पेट से|kadupu to|కడుపుతో|హామి|haamla|hamila|حاملہ
immobile: wheel ?chair|cannot walk|can'?t walk|cant walk|not walk|unable to walk|bedrid|paraly|bed-rid|chal nah|chal nai|nahi chal|चल नह|नहीं चल|लकवा|lakwa|व्हीलचेयर|व्हील|nadavale|nadavalek|నడవలే|పక్షవాత|మంచాన|వీల్‌?చైర్|వీల్ చైర్|چل نہ|معذور
injured: injur|hurt|bleed|broken leg|broken arm|broke her|broke his|fractur|wound|ghayal|घायल|चोट|chot$|chot lag|haddi|हड्डी|khoon|खून|debba|దెబ్బ|గాయ|gaaya|gayam|రక్త|raktam|زخم|چوٹ
diabetes: insulin|diabet|sugar|शुगर|इंसुलिन|मधुमेह|షుగర్|ఇన్సులిన్|మధుమేహ|شوگر
dialysis: dialys|डायलिस|డయాలిసిస్|డయాలసిస్|kidney|किडनी|కిడ్నీ
breath: oxygen|asthma|inhaler|breath|nebul|saans|सांस|साँस|दमा|ऑक्सीजन|ఆక్సిజన్|ఆస్తమా|ఊపిరి|oopiri|ఆయాసం|سانس
heart: heart|dil ka|दिल का|दिल की|హార్ట్|గుండె|gunde
fever: fever|bukhar|बुखार|jwar|జ్వర|بخار
blind: blind|cannot see|andha|अंधे|अंधा|దృష్టి|గుడ్డి|కళ్ళు కనప|نابین
deaf: deaf|cannot hear|mute|बहर|गूंग|చెవిటి|మూగ
student: student|vidyarthi|chhatr|विद्यार्थी|छात्र|విద్యార్థ|طالب
worker: worker|labou?r|mazdoor|majdoor|मजदूर|मज़दूर|kooli|coolie|కూలీ|కార్మిక|karmik|staff|watchman|guard|वॉचमैन|चौकीदार|వాచ్‌?మ|سکیورٹی|مزدور
passenger: passenger|यात्री|सवारी|ప్రయాణిక|prayani|yatri|مسافر
goat: goat|bakri|bakre|बकरी|बकरे|మేక|meka$|mekalu|sheep|గొర్రె|بکری
cow: cow$|cows|buffalo|cattle|gaay|bhains|गाय|भैंस|ఆవు|గేదె|గేద|gede|aavu
dog: dog|kutt|कुत्त|కుక్క|kukka|کتا|کتے
school: school|iskool|skool|स्कूल|विद्यालय|స్కూల్|పాఠశాల|badi$|badilo|బడి|سکول|اسکول
college: college|कॉलेज|कालेज|కాలేజ్|కాలేజీ|కళాశాల|کالج
hostel: hostel|हॉस्टल|होस्टल|హాస్టల్|pg$|ہاسٹل
temple: temple|mandir|मंदिर|मन्दिर|gudi$|gudilo|gudi |గుడి|దేవాలయ|కోవెల|ఆలయ|مندر
mosque: mosque|masjid|masid|मस्जिद|మసీదు|మస్జిద్|مسجد
church: church|girja|चर्च|गिरजा|చర్చి|చర్చ్|چرچ
dargah: dargah|darga$|दरगाह|దర్గా|درگاہ
hospital: hospital|aspatal|haspatal|अस्पताल|हॉस्पिटल|asupatri|aasupatri|aaspatri|ఆసుపత్రి|ఆస్పత్రి|హాస్పిటల్|ہسپتال|اسپتال
clinic: clinic|dispensary|क्लिनिक|क्लीनिक|దవాఖానా|dawakhana|క్లినిక్|دواخانہ
pharmacy: medical (shop|store|hall)|pharmacy|chemist|मेडिकल|दवा की|మెడికల్|మందుల షాప|mandula
shop: shop|store$|dukan|dukaan|दुकान|दूकान|kirana|किराना|किरान|కిరాణ|dukanam|దుకాణ|షాపు|షాప్|kottu|కొట్టు|دکان
bakery: bakery|बेकरी|బేకరీ|بیکری
tailor: tailor|darzi|darji|दर्जी|दर्ज़ी|टेलर|టైలర్|దర్జీ|درزی
barber: barber|salon|saloon|नाई की|सैलून|సెలూన్|మంగలి
garage: garage|workshop|mechanic|मैकेनिक|मिस्त्री|गैराज|మెకానిక్|గ్యారేజ్|గ్యారేజీ|వర్క్‌?షాప్|گیراج
godown: godown|godam|warehouse|गोदाम|గోదాము|గోడౌన్|గిడ్డంగి|گودام
factory: factory|फैक्ट्री|फैक्टरी|कारखान|karkhana|ఫ్యాక్టరీ|ఫాక్టరీ|కర్మాగార|فیکٹری
petrol: petrol|fuel|पेट्रोल|పెట్రోల్|بیٹرول|پٹرول
bank: bank$|atm$|बैंक|एटीएम|బ్యాంక్|బ్యాంకు|ఏటీఎం|بینک
hotel: hotel|restaurant|tiffin|mess$|dhaba|होटल|ढाबा|टिफिन|హోటల్|టిఫిన్|మెస్|ہوٹل
library: library|लाइब्रेरी|पुस्तकाल|లైబ్రరీ|గ్రంథాలయ
hall: function hall|community hall|marriage hall|convention|shaadi ?khana|शादीखान|फंक्शन|सामुदायिक|ఫంక్షన్|కమ్యూనిటీ|కల్యాణ|شادی خانہ
flats: apartment|flat$|flats|residency|complex|अपार्टमेंट|फ्लैट|कॉम्प्लेक्स|అపార్ట్|ఫ్లాట్|కాంప్లెక్స్|అపార్టుమెంట్|اپارٹمنٹ|فلیٹ
hut: hut$|huts|shed$|sheds|tin roof|tin sheet|jhopd|jhuggi|झोपड़|झुग्गी|टीन|gudise|గుడిసె|రేకుల|rekula|షెడ్|جھونپڑ
park: park$|पार्क|పార్క్|పార్కు|پارک
field: playground|play ground|maidan|मैदान|గ్రౌండ్|మైదాన|میدان
bridge: bridge|pul$|pulia|पुल$|पुलिया|vantena|వంతెన|బ్రిడ్జ్|బ్రిడ్జి|flyover|फ्लाईओवर|ఫ్లైఓవర్|پل$
station: metro|railway|मेट्रो|रेलवे|మెట్రో|రైల్వే|میٹرو
busstop: bus ?stop|bus ?stand|bus depot|बस स्टॉप|बस स्टैंड|बस अड्ड|బస్‌? ?స్టాప్|బస్‌? ?స్టాండ్|బస్టాండ్|بس اسٹ
tank: water tank|overhead tank|tanki|टंकी|टैंक|ట్యాంక్|ట్యాంకు|نل ٹینک
transformer: transformer|ट्रांसफ|ట్రాన్స్‌?ఫార్మ
drain: nala$|naala|nalla$|drain|नाला|नाले|నాలా|కాలువ|kaluva|کنال|نالہ
market: market|bazaar|bazar|mandi$|बाज़ार|बाजार|मार्केट|मंडी|మార్కెట్|బజార్|సంత|بازار
anganwadi: anganwadi|आंगनवाड़ी|आंगनबाड़ी|అంగన్‌?వాడీ
gym: gym$|जिम|జిమ్|akhada|अखाड़
cinema: cinema|theatre|theater|talkies|सिनेमा|टॉकीज|థియేటర్|టాకీస్|సినిమా
grave: graveyard|kabristan|cemetery|कब्रिस्तान|श्मशान|smashan|శ్మశాన|సమాధు|قبرستان
well: well$|kuan|कुआं|कुएं|bavi$|బావి
gate: gate$|गेट|గేటు|గేట్|گیٹ
tower: cell tower|mobile tower|tower$|टावर|టవర్|ٹاور
laundry: laundry|dhobi|धोबी|ఇస్త్రీ|చాకలి|istri
blue: blue|neela|neeli|nila$|नीला|नीली|नीले|నీలం|నీలి|neelam|نیل
green: green|hara$|hari$|हरा$|हरी$|हरे$|aakupach|akupach|ఆకుపచ్చ|పచ్చ|ہرا|ہری|سبز
yellow: yellow|peela|peeli|पीला|पीली|पीले|pasupu|పసుపు|పీల
red: red$|laal|lal$|लाल|erra|ఎర్ర|ఎరుపు|لال
white: white|safed|safaid|सफेद|सफ़ेद|tella|తెల్ల|سفید
pink: pink|gulabi|गुलाबी|గులాబీ|గులాబి|گلابی
orange: orange|narangi|नारंगी|నారింజ
torch: torch|flash ?light|टॉर्च|टार्च|టార్చ్|టార్చి|ٹارچ
cloth: waving|saree|sari$|bedsheet|dupatta|कपड़ा|चादर|साड़ी|दुपट्टा|చీర|గుడ్డ ఊ|దుప్పటి|chaadar|chadar$
shock: electric|current|karant|करंट|बिजली|bijli|కరెంట్|విద్యుత్|shock|کرنٹ|بجلی
snake: snake|saanp|saamp|सांप|साँप|paamu|పాము|سانپ
collapse: collaps|crack|falling|gir gay|gir rahi|दीवार|deewar|diwar|goda$|గోడ|కూలి|دیوار
gas: gas$|cylinder|गैस|सिलेंडर|గ్యాస్|సిలిండర్
lift: lift$|elevator|लिफ्ट|లిఫ్ట్
twins: twins|judwa|जुड़वा|కవల
wedding: wedding|marriage|shaadi$|शादी$|పెళ్లి|pelli$
nurse: nurse|नर्स|నర్సు|నర్స్
driver: driver|ड्राइवर|డ్రైవర్|ڈرائیور
teacher: teacher|टीचर|मास्टर|టీచర్|సారు
`;
const bound = "(?<![\\p{L}\\p{M}\\p{N}])", end = "(?![\\p{L}\\p{M}\\p{N}])";
const starts = (words: string) => new RegExp(bound + "(?:" + words.split("|").map((w) => w.trimStart().replace(/\$$/, end)).join("|") + ")", "iu");
export const things: [name: string, test: RegExp][] = LIST.trim().split("\n").map((line) => { const at = line.indexOf(":"); return [line.slice(0, at), starts(line.slice(at + 1).trim())]; });
/** Where in or on something they are. Two different ones speak against the same people. */
export const spots = ["roof", "upstairs", "ground", "basement", "vehicle", "bus", "auto", "truck", "tree"];

// ---------- Numbers ----------
const NUMBERS: [number, string][] = [
  [1, "one|ek$|एक|okkaru|okkade|okkate|okka$|ఒక్క|ఒక$|oka$|ایک"], [2, "two|both|do$|donon|दो$|दोनों|iddaru|iddar|rendu|ఇద్దర|రెండు|دو$|دونوں"], [3, "three|teen$|tin$|तीन|mugguru|muggur|moodu|mudu$|ముగ్గుర|మూడు|تین"],
  [4, "four|chaar|char$|चार|naluguru|nalugur|nalugu|నలుగుర|నాలుగు|چار"], [5, "five|paanch|panch$|पांच|पाँच|aiduguru|aidugur|ayidu|aidu$|ఐదుగుర|అయిదుగుర|ఐదు|పదుగురు ఐదు|پانچ"], [6, "six$|chhe$|chhah|che$|chah$|छह|छः|छे$|छ$|aaruguru|aarugur|aru$|aaru$|ఆరుగుర|ఆరు$|چھ$|چھے"],
  [7, "seven$|saat$|sat$|सात|eduguru|edugur|yeduguru|edu$|yedu$|ఏడుగుర|ఏడు$|سات"], [8, "eight$|aath$|aat$|आठ|enimidi|enmidi|ఎనిమిది|ఎనమండుగుర|آٹھ"], [9, "nine$|nau$|नौ$|tommidi|thommidi|తొమ్మిది|తొమ్మండుగుర|نو$"], [10, "ten$|das$|dus$|दस$|padi$|పది$|పదిమంది|دس$"],
  [11, "eleven|gyarah|gyara$|ग्यारह|padakondu|పదకొండు|گیارہ"], [12, "twelve|barah|bara$|बारह|pannendu|పన్నెండు|بارہ"], [13, "thirteen|terah|तेरह|పదమూడు"], [14, "fourteen|chaudah|चौदह|పద్నాలుగు|పధ్నాలుగు"], [15, "fifteen|pandrah|पंद्रह|पन्द्रह|padihenu|పదిహేను|پندرہ"],
  [16, "sixteen|solah|सोलह|పదహారు"], [18, "eighteen|atharah|अठारह|పద్దెనిమిది"], [20, "twenty$|bees$|बीस|iravai$|ఇరవై$|بیس"], [25, "twenty[ -]five|pachees|pachis|पच्चीस|iravai aidu|ఇరవై ఐదు"], [30, "thirty|tees$|तीस|muppai|ముప్పై|تیس"], [40, "forty|chalees|चालीस|నలభై"], [50, "fifty|pachaas|pachas$|पचास|యాభై"]];
const number = NUMBERS.map(([n, w]) => [n, starts(w)] as const);
const digits = (s: string) => s.replace(/[\u0966-\u096f]/g, (c) => String(c.charCodeAt(0) - 0x966)).replace(/[\u0c66-\u0c6f]/g, (c) => String(c.charCodeAt(0) - 0xc66)).replace(/[\u06f0-\u06f9]/g, (c) => String(c.charCodeAt(0) - 0x6f0));
/** The number that a single word says, or null. */
export function numberOf(word: string): number | null {
  const d = /^\+?(\d{1,3})(?![\d.:])/.exec(word);
  return d ? Number(d[1]) : number.find(([, test]) => test.test(word))?.[0] ?? null;
}
const all = starts("people|persons?|person|members?|ppl|souls|of us|of them|log$|logon|logaan|logan|jane$|jan$|aadmi|admi$|insaan|afraad|लोग|जने|जन$|आदमी|इंसान|सदस्य|mandi|mandhi|manushul|మంది|మనుషుల|సభ్యుల|لوگ|افراد|بندے|passengers?|students?|workers?|labou?rers?|प्रवासी|यात्री|मजदूर|मज़दूर|छात्र|విద్యార్థ|కూలీ|కార్మిక|ప్రయాణిక|stuck|trapped|stranded|phas|fas$|fase|फंस|फँस|चिक्क|చిక్కు|cikku|chikku|family|parivar|परिवार|కుటుంబ|kutumb");
const some: [string, RegExp][] = [["child", starts("child|kid|bachch|bacch|bache$|बच्च|pilla|పిల్ల|بچ|babies|baby|infant|girls?$|boys?$|ladk|लड़क")], ["adult", starts("adult|grown|bade$|बड़े|pedda|పెద్ద|men$|man$|women|woman|ladies|lady|aurat|औरत|महिला|mahila|aadavaall|aadavall|ఆడవా|మహిళ|మగవా|elder|old|buzurg|बुजुर्ग|बुज़ुर्ग|बूढ़|ముసలి|వృద్ధ|عورت")]];
const we = starts("we are|we're|total|hum$|ham$|हम$|कुल|mem$|memu$|memmu|మేము|మేం|మొత్తం|mottam|ہم$");
const unit = starts("feet|foot|ft$|hours?|hrs?$|minutes?|mins?$|days?|floors?|storey|storeys|months?|years?|yrs?$|saal|sal$|साल|महीन|घंटे|मिनट|मंजिल|मंज़िल|manzil|manjil|ghante|ghanta|baje|बजे|feet|फीट|फुट|गली|gali|gully|lane|number|no$|नंबर|nambar|అడుగు|అంతస్తు|గంట|నిమిష|నెలల|ఏళ్ల|ఏళ్ళ|సంవత్సర|రోజు|nela|gantalu|gantala|nimish|antast|anthast|adugul|percent|%|km|meters?|metres?|st$|nd$|rd$|th$|boats?|phones?|houses?|గేదె|goats?|cows?|buffalo|dogs?|గంటల|منزل|گھنٹ");
/** How many people a text speaks about. "4 adults and 2 children" are six, "6 people with 2 children" are six too. */
export function peopleIn(text: string): number | null {
  const words = digits(text).split(/[\s,;:!?()।|/]+|\.(?=\s|$)/).filter(Boolean), parts = new Map<string, number>();
  let whole = 0;
  for (const [i, w] of words.entries()) {
    const joined = /^(\d{1,3})([^\d\s.:].*)$/.exec(w), n = joined ? Number(joined[1]) : numberOf(w);
    if (!n || n > 300) continue;
    const next = [joined?.[2] ?? "", words[i + 1] ?? "", words[i + 2] ?? "", (words[i + 1] ?? "") + " " + (words[i + 2] ?? "")], before = (words[i - 2] ?? "") + " " + (words[i - 1] ?? "");
    if (unit.test(next[0]) || (!next[0] && unit.test(next[1]))) continue;
    // Telugu counts people with words of their own, so those need no noun: ఆరుగురు is "six people".
    const human = /గుర|ద్దరు|gur|iddar|okkar|ఒక్కర/iu.test(w);
    const kind = some.find(([, test]) => next.slice(0, 2).some((x) => test.test(x)))?.[0];
    if (kind) parts.set(kind, (parts.get(kind) ?? 0) + n);
    else if (next.some((x) => all.test(x)) || human || we.test(words[i - 1] ?? "") || we.test((words[i - 2] ?? "") + " " + (words[i - 1] ?? "")) || /(famil\w*|group|total) of$/iu.test(before)) whole = Math.max(whole, n);
  }
  const sum = [...parts.values()].reduce((a, b) => a + b, 0);
  return Math.max(whole, whole && parts.size < 2 ? 0 : sum) || null;
}
const FLOOR: [number, string][] = [[1, "first|1st|pehl|pahl|पहली|पहले|modati|మొదటి|ఫస్ట్|फर्स्ट|پہلی"], [2, "second|2nd|doosr|dusr|दूसरी|दूसरे|rendo|రెండో|రెండవ|సెకండ్|सेकंड|دوسری"], [3, "third|3rd|teesr|tisr|तीसरी|तीसरे|moodo|mudo|మూడో|మూడవ|థర్డ్|थर्ड|تیسری"], [4, "fourth|4th|chauth|chouth|चौथी|चौथे|naalugo|nalugo|నాలుగో|నాలుగవ|چوتھی"], [5, "fifth|5th|paanchv|panchv|पांचवी|पाँचवी|aido|ఐదో|ఐదవ"]];
const STOREY = "(?:st|nd|rd|th|va|వ|वी|वीं)?[\\s-]*(?:floor|flr|manzil|manjil|manzi|mala$|मंजिल|मंज़िल|माले|माला|फ्लोर|antast|anthast|anthasth|అంతస్|ఫ్లోర్|منزل)";
const floors = FLOOR.map(([n, w]) => [n, new RegExp(bound + "(?:" + w.split("|").map((x) => x + "[\\p{L}\\p{M}]*").join("|") + "|" + n + ")" + STOREY, "iu")] as const);
export const floorIn = (text: string) => floors.find(([, test]) => test.test(digits(text)))?.[0] ?? null;

// Somebody who speaks about others is often far away from them, and so is the phone.
const away = new RegExp("(?:" + bound + "(?:my|mere|meri|mera|मेरे|मेरी|मेरा|hamare|हमारे|हमारी|naa|na|maa|ma|నా|మా|میرے|میری|میرا)\\s+(?:\\S+\\s+)?(?:parents?|mother|father|mom|mum|dad|brother|sister|uncle|aunt\\w*|cousin|grand\\w+|son|daughter|wife|husband|friends?|colleague|in-laws?|family|maa|baap|ma|abba|ammi|papa|mummy|bhai|behen|behan|chacha|chachi|dada|dadi|nana|nani|beta|beti|biwi|pati|dost|मां|माँ|माता|पिता|पापा|मम्मी|भाई|बहन|चाचा|चाची|दादा|दादी|नाना|नानी|बेटा|बेटी|पत्नी|पति|दोस्त|अब्बा|अम्मी|amma|nanna|nannagaru|akka|anna|annayya|tammudu|chelli|chellelu|pinni|babai|mama|atta|bharta|bharya|అమ్మ|నాన్న|అక్క|అన్న|తమ్ముడు|చెల్లి|చెల్లెలు|పిన్ని|బాబాయి|మామ|అత్త|భర్త|భార్య|స్నేహితు|ماں|والد|بھائی|بہن))|"
  + bound + "(?:i am (?:calling )?(?:in|from|at)|calling from|i'm (?:in|from|at)|i live in|from (?:bangalore|bengaluru|delhi|dubai|mumbai|pune|chennai|warangal|vijayawada)|main \\S+ (?:mein|me) hoon|मैं \\S+ में हूं|నేను \\S+లో ఉన్నా)", "iu");
export const aboutOthers = (text: string) => away.test(text);

const COMMON = new Set(("the and are is was were our his her their them they this that there here with from have has had not but for you your please help water flood send boat rescue save come fast quick quickly soon now still very people person persons house home inside outside near behind beside opposite front side road street lane gully colony area nagar mein main hai hain hum log paani pani ghar par pe ke ka ki ko se aur nahi nahin bhi jaldi madad bachao bachaiye bhejo bhejiye bhej yahan wahan andar bahar sab kuch koi baadh bar tak gaya gayi raha rahe rahi unki unka unke wale wali wala mandi neellu nillu neeru neeti lo unnaru unnam undi unnayi vachayi vacchayi vasthunnayi sahayam kapadandi pampandi pampinchandi twaraga dayachesi illu intlo inti maa mee meeru memu miru varada chala daggara pakkana venaka edurugaa eduruga ikkada akkada kuda kooda emi ledu levu cheyandi raandi randi one two three four five six seven eight nine ten hello sir madam bhai bhaiya anna akka ji").split(" ").map((w) => key(w)));
function key(word: string): string {
  let plain = latin(word);
  // Telugu hangs "in", "to" and "from" on the name itself: మలక్‌పేటలో.
  if (/[\u0c00-\u0c7f]/.test(word)) plain = plain.replace(/(?<=.{3})(loni|loo?|nunchi|nundi|ku|ki|la)$/, "");
  const t = sound(plain);
  return t.length < 2 ? "" : t[0] + t.slice(1).replace(/[aeiou]/g, "");
}
/** The words that could be names, by the sound of their consonants: మూసా నగర్, Moosa Nagar and मूसा नगर are the same. */
export function names(text: string): string[] {
  const out = new Set<string>();
  for (const w of text.split(/[^\p{L}\p{M}\p{N}'’\u200c\u200d]+/u)) {
    if (/\d/.test(w) || w.length < 3) continue;
    const k = key(w);
    if (k.length > 1 && !COMMON.has(k)) out.add(k);
  }
  return [...out];
}
