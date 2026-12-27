# The app's texts in English, Hindi and Telugu: python android/texts.py
# Lines marked with * come from src/replies.ts. A native speaker still has to check the Hindi and Telugu.
from pathlib import Path
from xml.sax.saxutils import escape
S = {
"channel_quiet": ("Listening for calls nearby", "आसपास की पुकार सुनना", "దగ్గరి పిలుపులు వినడం"),
"channel_loud": ("Calls for help and answers", "मदद की पुकार और जवाब", "సహాయ పిలుపులు, సమాధానాలు"),
"listening": ("Ready to pass on calls for help", "मदद की पुकार आगे भेजने के लिए तैयार", "సహాయ పిలుపులను అందించడానికి సిద్ధం"),
"listening_why": ("Works without internet and signal", "इंटरनेट और सिग्नल के बिना काम करता है", "ఇంటర్నెట్, సిగ్నల్ లేకున్నా పని చేస్తుంది"),
"sos_action": ("SOS. Call for help", "SOS. मदद के लिए पुकारें", "SOS. సహాయం కోసం పిలవండి"),
"hold": ("Press and hold", "दबाकर रखें", "నొక్కి పట్టుకోండి"),
"keep_holding": ("Keep holding until it is full", "पूरा भरने तक दबाए रखें", "నిండే వరకు పట్టుకోండి"),
"internet": ("Internet", "इंटरनेट", "ఇంటర్నెట్"), "text": ("SMS", "SMS", "SMS"), "bluetooth": ("Bluetooth", "ब्लूटूथ", "బ్లూటూత్"),
"way3": ("You have internet", "इंटरनेट है", "ఇంటర్నెట్ ఉంది"), "way3_how": ("Your SOS goes straight to the desk.", "आपका SOS सीधे डेस्क तक जाएगा।", "మీ SOS నేరుగా డెస్క్‌కు వెళ్తుంది."),
"way2": ("Signal, but no internet", "सिग्नल है, इंटरनेट नहीं", "సిగ్నల్ ఉంది, ఇంటర్నెట్ లేదు"), "way2_how": ("Your SOS goes by SMS and Bluetooth.", "आपका SOS SMS और ब्लूटूथ से जाएगा।", "మీ SOS SMS, బ్లూటూత్ ద్వారా వెళ్తుంది."),
"way0": ("By Bluetooth for now", "अभी ब्लूटूथ से", "ప్రస్తుతానికి బ్లూటూత్ ద్వారా"),
"way1": ("No internet, no signal", "इंटरनेट और सिग्नल नहीं है", "ఇంటర్నెట్, సిగ్నల్ లేవు"), "way1_how": ("Your SOS still goes out by Bluetooth, from phone to phone.", "फिर भी आपका SOS ब्लूटूथ से, फ़ोन से फ़ोन तक जाएगा।", "అయినా మీ SOS బ్లూటూత్ ద్వారా ఫోన్ నుంచి ఫోన్‌కు వెళ్తుంది."),
"turn_on": ("Turn on Bluetooth", "ब्लूटूथ चालू करें", "బ్లూటూత్ ఆన్ చేయండి"),
"need_bluetooth": ("Without Bluetooth, other phones cannot hear your SOS.", "ब्लूटूथ के बिना दूसरे फ़ोन आपका SOS नहीं सुन सकते।", "బ్లూటూత్ లేకుండా ఇతర ఫోన్లు మీ SOS వినలేవు."),
"voice_add": ("Add a voice message", "आवाज़ में संदेश जोड़ें", "వాయిస్ సందేశం జోడించండి"), "voice_stop": ("Recording %1$s · Tap to send", "रिकॉर्डिंग %1$s · भेजने के लिए छुएँ", "రికార్డింగ్ %1$s · పంపడానికి తాకండి"),
"voice_way": ("Voice message is on its way", "आवाज़ का संदेश जा रहा है", "వాయిస్ సందేశం వెళ్తోంది"), "voice_there": ("The desk has your voice message", "डेस्क को आपका संदेश मिल गया", "డెస్క్‌కు మీ సందేశం అందింది"),
"call_me": ("Call me", "मुझे कॉल करें", "నాకు కాల్ చేయండి"), "rings": ("Your phone rings soon", "अभी फ़ोन बजेगा", "మీ ఫోన్ ఇప్పుడు మోగుతుంది"),
"home": ("Home", "होम", "హోమ్"), "my_reports": ("My reports", "मेरी रिपोर्ट", "నా రిపోర్టులు"), "open_sos": ("Open SOS", "SOS खोलें", "SOS తెరవండి"),
"speak": ("Speak to report", "बोलकर बताएँ", "మాట్లాడి చెప్పండి"), "try_again": ("Try again", "फिर कोशिश करें", "మళ్ళీ ప్రయత్నించండి"),
"no_desk": ("No connection to Pehara", "Pehara से संपर्क नहीं", "Peharaతో కనెక్షన్ లేదు"), "weak": ("The connection is slow", "कनेक्शन धीमा है", "కనెక్షన్ నెమ్మదిగా ఉంది"),
"no_desk_why": ("SOS still works, by text message or from phone to phone.", "SOS फिर भी काम करता है, SMS से या फ़ोन से फ़ोन तक।", "SOS అయినా పనిచేస్తుంది, SMS ద్వారా లేదా ఫోన్ నుంచి ఫోన్‌కు."),
"talk": ("Voice agent", "वॉइस एजेंट", "వాయిస్ ఏజెంట్"), "call_112": ("Call 112", "112 पर कॉल", "112కు కాల్"),
"practice": ("If life is in danger, call 112.", "जान को खतरा हो तो 112 पर कॉल करें।", "ప్రాణాపాయం ఉంటే 112 కు కాల్ చేయండి."),
"calling": ("Calling for help", "मदद के लिए पुकार रहे हैं", "సహాయం కోసం పిలుస్తోంది"),
"desk_has_it": ("The desk has your SOS", "डेस्क को आपका SOS मिल गया", "డెస్క్‌కు మీ SOS అందింది"),
"crew_coming": ("A crew is on the way", "बचाव दल रास्ते में है", "రక్షణ బృందం వస్తోంది"), "all_safe": ("Everyone is safe", "सब सुरक्षित हैं", "అందరూ క్షేమం"),
"safe_sent": ("Telling the desk that you are safe", "डेस्क को बता रहे हैं कि आप सुरक्षित हैं", "మీరు క్షేమమని డెస్క్‌కు చెబుతోంది"),
"safe_why": ("Leave the phone on for a few minutes, so that the message gets through.", "कुछ मिनट फ़ोन चालू रखें, ताकि संदेश पहुँच जाए।", "సందేశం చేరేలా కొన్ని నిమిషాలు ఫోన్ ఆన్‌లో ఉంచండి."),
"sub_nobody": ("Going out by Bluetooth. No other phone has it yet.", "ब्लूटूथ से भेज रहे हैं। अभी किसी और फ़ोन तक नहीं पहुँचा।", "బ్లూటూత్ ద్వారా పంపుతోంది. ఇంకా ఏ ఫోన్‌కూ చేరలేదు."),
"sub_internet": ("Sending it through the internet.", "इंटरनेट से भेज रहे हैं।", "ఇంటర్నెట్ ద్వారా పంపుతోంది."),
"sub_sms": ("The SMS is sent. Waiting for the desk.", "SMS भेज दिया। डेस्क के जवाब का इंतज़ार।", "SMS పంపబడింది. డెస్క్ సమాధానం కోసం వేచి ఉంది."),
"sub_off": ("Bluetooth is off, so nobody can hear it.", "ब्लूटूथ बंद है, इसलिए कोई नहीं सुन सकता।", "బ్లూటూత్ ఆఫ్‌లో ఉంది, కాబట్టి ఎవరూ వినలేరు."),
"sub_received": ("Keep the phone on. Their next answer comes here.", "फ़ोन चालू रखें। उनका अगला जवाब यहीं आएगा।", "ఫోన్ ఆన్‌లో ఉంచండి. వారి తదుపరి సమాధానం ఇక్కడే వస్తుంది."),
"sub_sent": ("Stay where they can see you.", "ऐसी जगह रहें जहाँ वे आपको देख सकें।", "వారికి కనిపించే చోట ఉండండి."),
"your_code": ("Your code: %1$s", "आपका कोड: %1$s", "మీ కోడ్: %1$s"), "code": ("Code %1$s", "कोड %1$s", "కోడ్ %1$s"),
"q_people": ("How many people?", "कितने लोग?", "ఎంత మంది?"),
"ten_more": ("10 or more", "10 या ज़्यादा", "10 లేదా ఎక్కువ"), "next": ("Next", "आगे", "తర్వాత"), "unknown": ("I don\u2019t know", "पता नहीं", "తెలియదు"), "fewer": ("Fewer", "कम", "తక్కువ"), "more": ("More", "ज़्यादा", "ఎక్కువ"),
"q_where": ("Where are you?", "आप कहाँ हैं?", "మీరు ఎక్కడ ఉన్నారు?"),
"roof": ("On the roof", "छत पर", "పైకప్పు మీద"), "upstairs": ("Upstairs", "ऊपर की मंज़िल", "పై అంతస్తు"), "groundfloor": ("Ground floor", "नीचे की मंज़िल", "కింది అంతస్తు"), "street": ("Outside", "बाहर", "బయట"), "vehicle": ("In a vehicle", "गाड़ी में", "వాహనంలో"), "tree": ("In a tree", "पेड़ पर", "చెట్టు మీద"),
"q_water": ("How deep is the water?", "पानी कितना गहरा है?", "నీళ్ళు ఎంత లోతు?"),
"ankle": ("Ankle", "टखना", "చీలమండ"), "knee": ("Knee", "घुटना", "మోకాలు"), "waist": ("Waist", "कमर", "నడుము"), "chest": ("Chest or higher", "छाती या ऊपर", "ఛాతీ లేదా పైన"), "chest_short": ("Chest", "छाती", "ఛాతీ"),
"q_move": ("Can everyone move alone?", "क्या सब खुद चल सकते हैं?", "అందరూ స్వయంగా కదలగలరా?"), "move_yes": ("Yes, everyone", "हाँ, सब", "అవును, అందరూ"), "move_no": ("No, somebody needs help", "नहीं, किसी को मदद चाहिए", "లేదు, ఒకరికి సహాయం కావాలి"), "move_yes_short": ("Can move", "चल सकते हैं", "కదలగలరు"), "move_no_short": ("Need help", "मदद चाहिए", "సహాయం కావాలి"),
"tips": ("Stay safe now", "अभी सुरक्षित रहें", "ఇప్పుడు సురక్షితంగా ఉండండి"), # *
"tip_high": ("Go to the highest floor.", "सबसे ऊपर की मंज़िल पर जाएँ।", "అన్నిటికంటే పై అంతస్తుకు వెళ్లండి."), # *
"tip_power": ("Do not touch anything electric if you are wet.", "गीले हों तो बिजली की कोई चीज़ न छुएँ।", "తడిగా ఉంటే కరెంటు వస్తువులను తాకకండి."), # *
"tip_walk": ("Do not walk, swim or drive through the water.", "पानी में न चलें, न तैरें, न गाड़ी चलाएँ।", "నీటిలో నడవకండి, ఈదకండి, వాహనం నడపకండి."), # *
"tip_phone": ("Keep the phone dry and save its battery.", "फ़ोन सूखा रखें और बैटरी बचाएँ।", "ఫోన్ పొడిగా ఉంచండి, బ్యాటరీ ఆదా చేయండి."), # *
"beacon_on": ("Signal with light and sound", "रोशनी और आवाज़ से संकेत", "వెలుతురు, శబ్దంతో సంకేతం"), "beacon_off": ("Stop light and sound", "रोशनी और आवाज़ बंद करें", "వెలుతురు, శబ్దం ఆపండి"),
"what": ("What happened?", "क्या हुआ?", "ఏం జరిగింది?"), "flood": ("Flood", "बाढ़", "వరద"), "earthquake": ("Earthquake", "भूकंप", "భూకంపం"), "cyclone": ("Cyclone", "चक्रवात", "తుఫాను"), "landslide": ("Landslide", "भूस्खलन", "కొండచరియ"), "change": ("Change", "बदलें", "మార్చండి"),
"travels": ("How your SOS travels", "आपका SOS कैसे जा रहा है", "మీ SOS ఎలా వెళ్తోంది"),
"st_nobody": ("Sending", "भेज रहे हैं", "పంపుతోంది"), "st_sending": ("Sending", "भेज रहे हैं", "పంపుతోంది"), "st_off": ("Off", "बंद", "ఆఫ్"), "st_none": ("Not available", "उपलब्ध नहीं", "అందుబాటులో లేదు"), "st_ready": ("Ready", "तैयार", "సిద్ధం"), "st_sent": ("Sent", "भेज दिया", "పంపబడింది"), "st_failed": ("Not sent, trying again", "नहीं गया, फिर कोशिश", "వెళ్ళలేదు, మళ్ళీ ప్రయత్నం"), "st_arrived": ("Arrived", "पहुँच गया", "చేరింది"), "st_tap_send": ("Tap to send it yourself", "खुद भेजने के लिए छुएँ", "మీరే పంపడానికి నొక్కండి"), "st_no_number": ("No number set", "नंबर नहीं है", "నంబర్ లేదు"), "st_no_desk": ("No address set", "पता नहीं है", "చిరునామా లేదు"),
"all_safe_q": ("Are all of you safe?", "क्या आप सब सुरक्षित हैं?", "మీరందరూ క్షేమంగా ఉన్నారా?"),
"all_safe_why": ("The desk was told that you were brought to safety.", "डेस्क को बताया गया है कि आपको सुरक्षित जगह पहुँचा दिया गया।", "మిమ్మల్ని సురక్షిత ప్రదేశానికి చేర్చారని డెస్క్‌కు చెప్పారు."),
"yes_all": ("Yes, all safe", "हाँ, सब सुरक्षित", "అవును, అందరం క్షేమం"),
"still_here": ("No, still here", "नहीं, यहीं हैं", "లేదు, ఇక్కడే ఉన్నాం"),
"we_are_safe": ("We are safe", "हम सुरक्षित हैं", "మేము క్షేమం"), "sure_safe": ("Is everyone with you safe?", "क्या आपके साथ सब सुरक्षित हैं?", "మీతో ఉన్న అందరూ క్షేమమేనా?"), "yes": ("Yes, all safe", "हाँ, सब सुरक्षित", "అవును, అందరూ క్షేమం"), "no": ("No", "नहीं", "కాదు"), "done": ("Done", "ठीक है", "సరే"),
"near_you": ("Calls for help nearby", "आसपास मदद की पुकार", "దగ్గరి సహాయ పిలుపులు"), "passing_on": ("Your phone passes them on. The arrow points to them.", "आपका फ़ोन इन्हें आगे भेज रहा है। तीर उनकी ओर है।", "మీ ఫోన్ వీటిని ముందుకు పంపుతోంది. బాణం వారి వైపు చూపుతుంది."), "someone_calls": ("Someone near you needs help", "आपके पास किसी को मदद चाहिए", "మీ దగ్గర ఒకరికి సహాయం కావాలి"), "tap_to_see": ("Tap to see how far", "कितनी दूर है, देखने के लिए छुएँ", "ఎంత దూరమో చూడటానికి నొక్కండి"),
"desk_knows": ("The desk knows", "डेस्क को पता है", "డెస్క్‌కు తెలుసు"), "desk_unaware": ("Not at the desk yet", "अभी डेस्क तक नहीं पहुँचा", "ఇంకా డెస్క్‌కు చేరలేదు"), "is_safe": ("They say they are safe", "वे कहते हैं कि सुरक्षित हैं", "వారు క్షేమమని చెప్పారు"), "no_place": ("Place not known", "जगह पता नहीं", "ప్రదేశం తెలియదు"), "people_unknown": ("Number of people not known", "लोगों की संख्या पता नहीं", "ఎంత మందో తెలియదు"), "near_none": ("Nobody near you is calling for help.", "आपके पास कोई मदद नहीं माँग रहा।", "మీ దగ్గర ఎవరూ సహాయం కోసం పిలవడం లేదు."),
"ready_title": ("Help, even without a network", "नेटवर्क के बिना भी मदद", "నెట్‌వర్క్ లేకున్నా సహాయం"), "ready_why": ("Your SOS goes from phone to phone until it reaches the rescue desk.", "आपका SOS फ़ोन से फ़ोन होते हुए बचाव डेस्क तक पहुँचता है।", "మీ SOS ఫోన్ నుంచి ఫోన్‌కు వెళ్తూ రక్షణ డెస్క్‌కు చేరుతుంది."),
"why_bluetooth": ("Reaches other phones without a network.", "नेटवर्क के बिना दूसरे फ़ोन तक पहुँचता है।", "నెట్‌వర్క్ లేకుండా ఇతర ఫోన్లను చేరుతుంది."), "why_place": ("Only sent when you call for help.", "केवल मदद माँगने पर भेजी जाती है।", "సహాయం కోరినప్పుడే పంపబడుతుంది."), "why_sms": ("For when there is signal but no internet.", "जब सिग्नल हो पर इंटरनेट न हो।", "సిగ్నల్ ఉండి ఇంటర్నెట్ లేనప్పుడు."),
"place": ("Location", "जगह", "స్థానం"), "get_ready": ("Get ready", "तैयार हो जाएँ", "సిద్ధం అవ్వండి"),
"settings": ("Settings", "सेटिंग", "సెట్టింగ్‌లు"), "language": ("Language", "भाषा", "భాష"), "help_others": ("Pass on calls from others", "दूसरों की पुकार आगे भेजें", "ఇతరుల పిలుపులను అందించు"), "help_others_why": ("Uses little battery. It can save somebody\u2019s life.", "बैटरी कम लगती है। इससे किसी की जान बच सकती है।", "తక్కువ బ్యాటరీ వాడుతుంది. ఒకరి ప్రాణం కాపాడవచ్చు."), "keep_awake": ("Keep running in the background", "बैकग्राउंड में चलता रहे", "నేపథ్యంలో నడుస్తూ ఉండాలి"), "keep_awake_why": ("Some phones stop apps to save battery.", "कुछ फ़ोन बैटरी बचाने के लिए ऐप बंद कर देते हैं।", "కొన్ని ఫోన్లు బ్యాటరీ కోసం యాప్‌లను ఆపేస్తాయి."),
"for_desk": ("For the rescue desk", "बचाव डेस्क के लिए", "రక్షణ డెస్క్ కోసం"), "desk_address": ("Desk address on the internet", "इंटरनेट पर डेस्क का पता", "ఇంటర్నెట్‌లో డెస్క్ చిరునామా"), "desk_number": ("Desk number for SMS", "SMS के लिए डेस्क का नंबर", "SMS కోసం డెస్క్ నంబర్"), "agent_number": ("Voice agent number", "वॉइस एजेंट का नंबर", "వాయిస్ ఏజెంట్ నంబర్"), "is_desk_phone": ("This phone receives the desk\u2019s SMS", "यह फ़ोन डेस्क के SMS लेता है", "ఈ ఫోన్ డెస్క్ SMSలు స్వీకరిస్తుంది"), "bad_address": ("Start with https://", "https:// से शुरू करें", "https:// తో మొదలుపెట్టండి"), "save": ("Save", "सहेजें", "సేవ్ చేయండి"), "back": ("Back", "वापस", "వెనుకకు"),
"channel_alarm": ("Danger where you are", "आपके इलाके में ख़तरा", "మీ ప్రాంతంలో ప్రమాదం"),
"reports": ("Reports", "रिपोर्ट", "రిపోర్టులు"), "map": ("Map", "नक्शा", "మ్యాప్"), "alerts": ("Warnings", "चेतावनी", "హెచ్చరికలు"),
"lv_danger": ("Danger. Act now.", "ख़तरा। अभी कदम उठाएँ।", "ప్రమాదం. ఇప్పుడే స్పందించండి."), "lv_ready": ("Be ready.", "तैयार रहें।", "సిద్ధంగా ఉండండి."), "lv_over": ("It is over", "ख़तरा टल गया", "ప్రమాదం ముగిసింది"),
"in_area": ("You are inside the danger area", "आप ख़तरे वाले इलाके में हैं", "మీరు ప్రమాద ప్రాంతంలో ఉన్నారు"),
"out_area": ("You are outside, %s from its edge", "आप बाहर हैं, किनारे से %s दूर", "మీరు బయట ఉన్నారు, అంచు నుండి %s దూరం"),
"no_area": ("Turn on location to see if you are inside", "आप अंदर हैं या नहीं, यह जानने के लिए लोकेशन चालू करें", "మీరు లోపల ఉన్నారో లేదో తెలియడానికి లొకేషన్ ఆన్ చేయండి"),
"until": ("Until %s", "%s तक", "%s వరకు"), "test_mark": ("Test", "टेस्ट", "టెస్ట్"), "around_place": ("Around %s", "%s के आसपास", "%s చుట్టుపక్కల"), "whole_city": ("All of Hyderabad", "पूरा हैदराबाद", "హైదరాబాద్ అంతా"),
"v_flood": ("River %s m above normal", "नदी सामान्य से %s मीटर ऊपर", "నది సాధారణం కంటే %s మీ. ఎత్తు"), "v_wind": ("Gusts up to %s km/h", "हवा के झोंके %s किमी/घंटा तक", "గాలి వేగం గంటకు %s కి.మీ. వరకు"),
"v_quake": ("Shaking of %s mg", "कंपन %s mg", "ప్రకంపన %s mg"), "v_slope": ("Slopes move %s mm/h", "ढलान %s मिमी/घंटा खिसक रही है", "వాలు గంటకు %s మి.మీ. కదులుతోంది"),
"calm_title": ("No warning right now", "अभी कोई चेतावनी नहीं", "ప్రస్తుతం హెచ్చరిక లేదు"), "calm_why": ("This phone tells you at once when the desk sends one. It listens by internet and by Bluetooth, also through other phones.", "डेस्क चेतावनी भेजते ही यह फ़ोन बताएगा। यह इंटरनेट और ब्लूटूथ से सुनता है, दूसरे फ़ोनों के ज़रिए भी।", "డెస్క్ హెచ్చరిక పంపగానే ఈ ఫోన్ చెబుతుంది. ఇంటర్నెట్, బ్లూటూత్ ద్వారా, ఇతర ఫోన్ల ద్వారా కూడా వింటుంది."),
"see_map": ("See it on the map", "नक्शे पर देखें", "మ్యాప్‌లో చూడండి"), "need_help": ("I need help", "मुझे मदद चाहिए", "నాకు సహాయం కావాలి"), "do_now": ("What to do", "क्या करें", "ఏమి చేయాలి"), "you": ("You", "आप", "మీరు"),
"by_phones": ("Came from another phone by Bluetooth", "ब्लूटूथ से, दूसरे फ़ोन के ज़रिए आई", "బ్లూటూత్‌తో మరో ఫోన్ ద్వారా వచ్చింది"), "tap_steps": ("Tap to see what to do.", "क्या करना है, देखने के लिए छुएँ।", "ఏమి చేయాలో చూడటానికి నొక్కండి."),
"f1": ("Go to a higher floor or higher ground now.", "अभी ऊपर की मंज़िल या ऊँची जगह पर जाएँ।", "ఇప్పుడే పై అంతస్తుకు లేదా ఎత్తైన చోటికి వెళ్ళండి."), "f2": ("Do not walk or drive through the water.", "पानी में पैदल या गाड़ी से न जाएँ।", "నీళ్ళలో నడవకండి, వాహనం నడపకండి."), "f3": ("Stay away from drains and fallen wires.", "नालों और गिरे तारों से दूर रहें।", "కాలువలు, తెగిన తీగలకు దూరంగా ఉండండి."),
"c1": ("Stay indoors, away from windows.", "घर के अंदर रहें, खिड़कियों से दूर।", "ఇంట్లోనే, కిటికీలకు దూరంగా ఉండండి."), "c2": ("Go to a strong building if yours is weak.", "आपका घर कमज़ोर हो तो मज़बूत इमारत में जाएँ।", "మీ ఇల్లు బలహీనంగా ఉంటే బలమైన భవనానికి వెళ్ళండి."), "c3": ("If the wind stops suddenly, stay inside. It comes back.", "हवा अचानक रुके तो भी अंदर रहें। वह फिर आएगी।", "గాలి హఠాత్తుగా ఆగినా లోపలే ఉండండి. మళ్ళీ వస్తుంది."),
"e1": ("Drop, cover and hold on.", "झुकें, ढकें और पकड़े रहें।", "కిందకు వంగి, తల కప్పుకుని, గట్టిగా పట్టుకోండి."), "e2": ("Stay away from windows and outer walls.", "खिड़कियों और बाहरी दीवारों से दूर रहें।", "కిటికీలు, బయటి గోడలకు దూరంగా ఉండండి."), "e3": ("Use the stairs, never the lift.", "सीढ़ियों से जाएँ, लिफ़्ट से नहीं।", "మెట్లు వాడండి, లిఫ్ట్ వద్దు."),
"l1": ("Leave the slope and the foot of the hill now.", "ढलान और पहाड़ी के नीचे से अभी हट जाएँ।", "వాలు, కొండ దిగువ నుండి ఇప్పుడే వెళ్ళిపోండి."), "l2": ("Stay away from streams and valleys.", "नालों और घाटियों से दूर रहें।", "వాగులు, లోయలకు దూరంగా ఉండండి."), "l3": ("Listen for cracking trees or rolling stones.", "पेड़ टूटने या पत्थर लुढ़कने की आवाज़ पर ध्यान दें।", "చెట్లు విరిగే, రాళ్ళు దొర్లే శబ్దాలు గమనించండి."),
"r1": ("Charge your phone and a torch.", "फ़ोन और टॉर्च चार्ज करें।", "ఫోన్, టార్చ్ ఛార్జ్ చేయండి."), "r2": ("Put medicine, papers and water in one bag.", "दवा, काग़ज़ात और पानी एक थैले में रखें।", "మందులు, పత్రాలు, నీళ్ళు ఒక సంచిలో పెట్టండి."), "r3": ("Know the way to a safe place.", "सुरक्षित जगह का रास्ता जान लें।", "సురక్షిత చోటికి దారి తెలుసుకోండి."),
"about_you": ("About you", "आपके बारे में", "మీ గురించి"), "about_why": ("So rescuers know who to look for. It is sent only when you call for help.", "ताकि बचाव दल जाने किसे ढूँढना है। यह तभी भेजा जाता है जब आप मदद माँगते हैं।", "ఎవరిని వెతకాలో రక్షకులకు తెలియడానికి. మీరు సహాయం అడిగినప్పుడే పంపబడుతుంది."),
"my_name": ("Your name", "आपका नाम", "మీ పేరు"), "my_age": ("Age", "उम्र", "వయస్సు"), "my_phone": ("Your phone number", "आपका फ़ोन नंबर", "మీ ఫోన్ నంబర్"), "my_needs": ("What should rescuers know?", "बचाव दल को क्या पता होना चाहिए?", "రక్షకులకు ఏమి తెలియాలి?"),
"n_walk": ("I cannot walk", "मैं चल नहीं सकता/सकती", "నేను నడవలేను"), "n_medicine": ("I need medicine", "मुझे दवा चाहिए", "నాకు మందులు కావాలి"), "n_pregnant": ("I am pregnant", "मैं गर्भवती हूँ", "నేను గర్భవతిని"), "n_child": ("I have a small child", "मेरे साथ छोटा बच्चा है", "నాతో చిన్న బిడ్డ ఉంది"), "n_senses": ("I see or hear badly", "मुझे कम दिखता या सुनाई देता है", "నాకు సరిగా కనిపించదు లేదా వినిపించదు"),
"about_open": ("Phones nearby can pick up your name and age by Bluetooth. Your number goes to the desk only, over the internet.", "आसपास के फ़ोन ब्लूटूथ से आपका नाम और उम्र पा सकते हैं। आपका नंबर केवल इंटरनेट से डेस्क को जाता है।", "దగ్గరి ఫోన్లు బ్లూటూత్‌లో మీ పేరు, వయస్సు అందుకోగలవు. మీ నంబర్ ఇంటర్నెట్ ద్వారా డెస్క్‌కు మాత్రమే వెళ్తుంది."),
"skip": ("Skip", "छोड़ें", "వదిలేయండి"), "add_name": ("Add your name", "अपना नाम जोड़ें", "మీ పేరు చేర్చండి"), "optional": ("optional", "वैकल्पिक", "ఐచ్ఛికం"),
}
P = {
"heard_by": (("%d phone passes it on", "%d phones pass it on"), ("%d फ़ोन इसे आगे भेज रहा है", "%d फ़ोन इसे आगे भेज रहे हैं"), ("%d ఫోన్ దీన్ని ముందుకు పంపుతోంది", "%d ఫోన్లు దీన్ని ముందుకు పంపుతున్నాయి")),
"people": (("%d person", "%d people"), ("%d व्यक्ति", "%d लोग"), ("%d వ్యక్తి", "%d మంది")),
}
res = Path(__file__).parent / "app/src/main/res"
clean = lambda s: escape(s).replace("'", "\\'")
for n, folder in enumerate(("values", "values-hi", "values-te")):
    lines = [f'    <string name="{k}">{clean(v[n])}</string>' for k, v in S.items()]
    lines += [f'    <plurals name="{k}"><item quantity="one">{clean(v[n][0])}</item><item quantity="other">{clean(v[n][1])}</item></plurals>' for k, v in P.items()]
    (res / folder / "strings.xml").write_text('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n' + "\n".join(lines) + "\n</resources>\n", encoding="utf8", newline="\n")
print(len(S) + len(P), "texts in 3 languages")
