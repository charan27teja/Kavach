// Every automatic reply, word for word. Gemini never writes to the public: a reply must not
// promise a rescue that nobody has sent. A native speaker should check the Hindi and Telugu.
export type Lang = "en" | "hi" | "te";
export type Line = "hello" | "where" | "closer" | "got" | "many" | "pin" | "exact" | "added" | "person" | "unread" | "outside" | "sent" | "arrived" | "aboard" | "landed" | "closed" | "nocall" | "tips" | "kind" | "far" | "understood" | "standing" | "noted" | "exactly" | "unclear" | "count" | "spot" | "received" | "flooded" | "askAll" | "askPlace" | "askCount" | "joined" | "review" | "nature" | "cause" | "askNature" | "askCause";

const lines: Record<Line, Record<Lang, string>> = {
  hello: {
    en: "Pehara disaster desk. Tell us what happened, where and how many need help. Send text, voice, a photo or a location.",
    hi: "पहरा सहायता केंद्र। क्या हुआ, कहाँ और कितने लोगों को मदद चाहिए? आप संदेश, आवाज़, तस्वीर या लोकेशन भेज सकते हैं।",
    te: "పెహరా సహాయ కేంద్రం. ఏం జరిగింది, ఎక్కడ, ఎంత మందికి సహాయం కావాలి? సందేశం, వాయిస్, ఫోటో లేదా లొకేషన్ పంపవచ్చు.",
  },
  where: {
    en: "We read your message, but not where you are. Please send your location, or the nearest landmark.",
    hi: "आपका संदेश मिला, लेकिन जगह पता नहीं चली। कृपया अपनी लोकेशन या पास की कोई पहचान वाली जगह भेजें।",
    te: "మీ సందేశం అందింది, కానీ మీరు ఎక్కడ ఉన్నారో తెలియలేదు. దయచేసి మీ లొకేషన్ లేదా దగ్గరలోని గుర్తు పంపండి.",
  },
  closer: {
    en: "Your report is on the rescue map near {place}. Please send your exact location so that a crew can find you.",
    hi: "आपकी रिपोर्ट {place} के पास रेस्क्यू मैप पर है। कृपया अपनी सही लोकेशन भेजें ताकि टीम आपको ढूँढ सके।",
    te: "మీ రిపోర్ట్ {place} దగ్గర రెస్క్యూ మ్యాప్‌లో ఉంది. బృందం మిమ్మల్ని కనుగొనడానికి దయచేసి మీ ఖచ్చితమైన లొకేషన్ పంపండి.",
  },
  got: {
    en: "Your report is on the rescue map: {place}. The desk will review it.",
    hi: "आपकी रिपोर्ट रेस्क्यू मैप पर है: {place}। कंट्रोल रूम इसे देखेगा।",
    te: "మీ రిపోర్ట్ రెస్క్యూ మ్యాప్‌లో ఉంది: {place}. కంట్రోల్ రూమ్ దీన్ని చూస్తుంది.",
  },
  many: { en: "How many people need help?", hi: "कितने लोगों को मदद चाहिए?", te: "ఎంత మందికి సహాయం కావాలి?" },
  pin: {
    en: "We have your location. What is happening, and how many people need help?",
    hi: "आपकी लोकेशन मिल गई। क्या हो रहा है और कितने लोगों को मदद चाहिए?",
    te: "మీ లొకేషన్ అందింది. ఏం జరుగుతోంది, ఎంత మందికి సహాయం కావాలి?",
  },
  exact: { en: "Thank you. We now have your exact location.", hi: "धन्यवाद। आपकी सही लोकेशन मिल गई।", te: "ధన్యవాదాలు. మీ ఖచ్చితమైన లొకేషన్ అందింది." },
  added: { en: "Thank you. We added this to your report.", hi: "धन्यवाद। हमने इसे आपकी रिपोर्ट में जोड़ दिया।", te: "ధన్యవాదాలు. దీన్ని మీ రిపోర్ట్‌కు జోడించాము." },
  person: { en: "Someone at the desk will read your message.", hi: "कंट्रोल रूम से कोई आपका संदेश पढ़ेगा।", te: "కంట్రోల్ రూమ్‌లో ఒకరు మీ సందేశం చదువుతారు." },
  unread: {
    en: "We could not read this. Please type your message, with your location and the number of people.",
    hi: "हम इसे पढ़ नहीं पाए। कृपया लिखकर भेजें, साथ में अपनी जगह और लोगों की संख्या बताएँ।",
    te: "దీన్ని చదవలేకపోయాము. దయచేసి మీ స్థలం, ఎంత మంది ఉన్నారో టైప్ చేసి పంపండి.",
  },
  outside: { en: "This desk covers Hyderabad only, so we cannot help at that place.", hi: "यह डेस्क केवल हैदराबाद के लिए है, इसलिए हम उस जगह मदद नहीं कर सकते।", te: "ఈ డెస్క్ హైదరాబాద్‌కు మాత్రమే, కాబట్టి ఆ ప్రదేశంలో సహాయం చేయలేము." },
  sent: { en: "{crew} is on the way to you.", hi: "{crew} आपकी ओर आ रही है।", te: "{crew} మీ దగ్గరకు వస్తోంది." },
  arrived: { en: "{crew} has arrived.", hi: "{crew} पहुँच गई है।", te: "{crew} చేరుకుంది." },
  aboard: { en: "You are on board. Going to {place}.", hi: "आप सवार हैं। {place} जा रहे हैं।", te: "మీరు ఎక్కారు. {place} కు వెళ్తున్నారు." },
  landed: { en: "Everyone on your report has been dropped at safety.", hi: "आपकी रिपोर्ट के सभी लोग सुरक्षित जगह पहुँच गए हैं।", te: "మీ రిపోర్ట్‌లోని అందరూ సురక్షిత ప్రదేశానికి చేరుకున్నారు." },
  // Follows NDMA India's flood advice and ready.gov. It must never suggest that help is already coming.
  tips: {
    en: "Stay safe now:\n1. Go to the highest floor. Go on the roof only if you must, and signal from there.\n2. Do not touch anything electric if you are wet or standing in water. Switch off the mains only if it is dry there.\n3. Do not walk, swim or drive through the water.\n4. Do not eat or drink anything the flood water touched.\n5. Save your phone battery.",
    hi: "अभी सुरक्षित रहें:\n1. सबसे ऊपर की मंज़िल पर जाएँ। छत पर तभी जाएँ जब ज़रूरी हो, और वहाँ से इशारा करें।\n2. गीले हों या पानी में खड़े हों तो बिजली की कोई चीज़ न छुएँ। मेन स्विच तभी बंद करें जब वहाँ सूखा हो।\n3. पानी में न चलें, न तैरें, न गाड़ी चलाएँ।\n4. बाढ़ का पानी जिस खाने या पानी को छू गया हो, उसे न लें।\n5. फ़ोन की बैटरी बचाएँ।",
    te: "ఇప్పుడు సురక్షితంగా ఉండండి:\n1. అన్నిటికంటే పై అంతస్తుకు వెళ్లండి. తప్పనిసరి అయితేనే మేడ పైకి వెళ్లి, అక్కడి నుంచి సైగ చేయండి.\n2. తడిగా ఉన్నా, నీటిలో నిలబడి ఉన్నా కరెంటు వస్తువులను తాకకండి. అక్కడ పొడిగా ఉంటేనే మెయిన్ స్విచ్ ఆపండి.\n3. నీటిలో నడవకండి, ఈదకండి, వాహనం నడపకండి.\n4. వరద నీరు తగిలిన ఆహారం, నీరు తీసుకోకండి.\n5. ఫోన్ బ్యాటరీ ఆదా చేయండి.",
  },
  nocall: { en: "We could not call you. Text us what happened, where you are and how many people need help.", hi: "हम आपको कॉल नहीं कर पाए। लिखकर बताइए क्या हुआ, आप कहाँ हैं और कितने लोगों को मदद चाहिए।", te: "మీకు కాల్ చేయలేకపోయాము. ఏం జరిగిందో, మీరు ఎక్కడ ఉన్నారో, ఎంత మందికి సహాయం కావాలో మెసేజ్ చేయండి." },
  understood: { en: "We understood: {place}.", hi: "हमने समझा: {place}।", te: "మాకు అర్థమైంది: {place}." },
  noted: { en: "Your report is on the desk. An officer will review it.", hi: "आपकी रिपोर्ट डेस्क पर है। एक अधिकारी इसे देखेंगे।", te: "మీ రిపోర్ట్ డెస్క్‌లో ఉంది. ఒక అధికారి దీన్ని చూస్తారు." },
  exactly: { en: "Please send your exact location or the nearest landmark, so that a crew can find you.", hi: "कृपया अपनी सही लोकेशन या पास की कोई पहचान वाली जगह भेजें, ताकि टीम आपको ढूँढ सके।", te: "బృందం మిమ్మల్ని కనుగొనడానికి దయచేసి మీ ఖచ్చితమైన లొకేషన్ లేదా దగ్గరలోని గుర్తు పంపండి." },
  standing: {
    en: "Your report is on the desk. No crew has been sent yet. We will write to you when one is on the way.",
    hi: "आपकी रिपोर्ट डेस्क पर है। अभी कोई टीम नहीं भेजी गई है। टीम निकलने पर हम आपको लिखेंगे।",
    te: "మీ రిపోర్ట్ డెస్క్‌లో ఉంది. ఇంకా బృందాన్ని పంపలేదు. బృందం బయలుదేరగానే మీకు రాస్తాము.",
  },
  kind: { en: "What happened? Flood, earthquake, landslide or cyclone?", hi: "क्या हुआ? बाढ़, भूकंप, भूस्खलन या चक्रवात?", te: "ఏం జరిగింది? వరద, భూకంపం, కొండచరియలు విరిగిపడటం లేదా తుఫాను?" },
  far: { en: "No Pehara desk covers that place, so we cannot help there.", hi: "उस जगह के लिए पहरा का कोई डेस्क नहीं है, इसलिए हम वहाँ मदद नहीं कर सकते।", te: "ఆ ప్రదేశానికి పెహరా డెస్క్ లేదు, కాబట్టి అక్కడ సహాయం చేయలేము." },
  // Only for direct messages. They are private, so an address and a phone number may be asked for.
  askAll: {
    en: "This is the Pehara Disaster Response Desk. To register a report, please state the nature of the emergency, your location and the number of people affected.",
    hi: "यह पहरा आपदा सहायता केंद्र है। रिपोर्ट दर्ज करने के लिए कृपया घटना का विवरण, अपना स्थान और प्रभावित लोगों की संख्या बताएँ।",
    te: "ఇది పహారా విపత్తు సహాయ కేంద్రం. రిపోర్ట్ నమోదు కోసం దయచేసి సంఘటన వివరాలు, మీ ప్రదేశం, బాధితుల సంఖ్య తెలియజేయండి.",
  },
  askPlace: {
    en: "Your message has been received. Please provide your area or the nearest landmark so that the correct location can be identified.",
    hi: "आपका संदेश प्राप्त हुआ। सही स्थान की पहचान के लिए कृपया अपना इलाका या निकटतम पहचान-स्थल बताएँ।",
    te: "మీ సందేశం అందింది. సరైన ప్రదేశాన్ని గుర్తించేందుకు దయచేసి మీ ప్రాంతం లేదా సమీప గుర్తును తెలియజేయండి.",
  },
  askCount: {
    en: "Your report has been registered with the rescue desk. Please state the number of people affected.",
    hi: "आपकी रिपोर्ट कंट्रोल रूम में दर्ज कर ली गई है। कृपया प्रभावित लोगों की संख्या बताएँ।",
    te: "మీ రిపోర్ట్ కంట్రోల్ రూమ్‌లో నమోదైంది. దయచేసి బాధితుల సంఖ్యను తెలియజేయండి.",
  },
  askNature: {
    en: "Your report has been registered with the rescue desk. Please state the nature of the emergency, such as flood or earthquake, and the number of people affected.",
    hi: "आपकी रिपोर्ट कंट्रोल रूम में दर्ज कर ली गई है। कृपया बताएँ कि बाढ़, भूकंप या कोई और आपदा है और कितने लोग प्रभावित हैं।",
    te: "మీ రిపోర్ట్ కంట్రోల్ రూమ్‌లో నమోదైంది. వరద, భూకంపం వంటి ఏ విపత్తో, బాధితుల సంఖ్య ఎంతో దయచేసి తెలియజేయండి.",
  },
  askCause: {
    en: "Your report has been registered with the rescue desk. To identify a suitable crew, please state the nature of the emergency, such as flood or earthquake.",
    hi: "आपकी रिपोर्ट कंट्रोल रूम में दर्ज कर ली गई है। उचित दल भेजने का निर्णय लेने के लिए कृपया बताएँ कि बाढ़, भूकंप या कोई और आपदा है।",
    te: "మీ రిపోర్ట్ కంట్రోల్ రూమ్‌లో నమోదైంది. తగిన బృందాన్ని గుర్తించేందుకు, వరద, భూకంపం వంటి ఏ విపత్తో దయచేసి తెలియజేయండి.",
  },
  joined: {
    en: "This information has been added to your report for review by an officer. Please share any other details that may help us locate you, such as the house number, floor or a contact number.",
    hi: "यह जानकारी आपकी रिपोर्ट में जोड़ दी गई है। एक अधिकारी इसकी समीक्षा करेंगे। कृपया घर का नंबर, मंज़िल या संपर्क नंबर जैसी अन्य जानकारी भी भेजें, जिससे आपका स्थान पहचानने में सहायता मिले।",
    te: "ఈ సమాచారం మీ రిపోర్ట్‌కు జోడించబడింది, ఒక అధికారి దీన్ని పరిశీలిస్తారు. మిమ్మల్ని గుర్తించేందుకు సహాయపడే ఇంటి నంబర్, అంతస్తు, సంప్రదింపు నంబర్ వంటి ఇతర వివరాలను దయచేసి పంపండి.",
  },
  // Only for public posts.
  nature: {
    en: "Your report has been registered with the rescue desk. Please reply with the nature of the emergency, such as flood or earthquake, and the number of people affected. Please do not post phone numbers publicly.",
    hi: "आपकी रिपोर्ट कंट्रोल रूम में दर्ज कर ली गई है। कृपया बताएँ कि बाढ़, भूकंप या कोई और आपदा है और कितने लोग प्रभावित हैं। कृपया फ़ोन नंबर सार्वजनिक रूप से न लिखें।",
    te: "మీ రిపోర్ట్ కంట్రోల్ రూమ్‌లో నమోదైంది. వరద, భూకంపం వంటి ఏ విపత్తో, బాధితుల సంఖ్య ఎంతో దయచేసి తెలియజేయండి. దయచేసి ఫోన్ నంబర్లను బహిరంగంగా పోస్ట్ చేయవద్దు.",
  },
  cause: {
    en: "Your report has been registered with the rescue desk. To identify a suitable crew, please reply with the nature of the emergency, such as flood or earthquake. Please do not post phone numbers publicly.",
    hi: "आपकी रिपोर्ट कंट्रोल रूम में दर्ज कर ली गई है। उचित दल भेजने का निर्णय लेने के लिए कृपया बताएँ कि बाढ़, भूकंप या कोई और आपदा है। कृपया फ़ोन नंबर सार्वजनिक रूप से न लिखें।",
    te: "మీ రిపోర్ట్ కంట్రోల్ రూమ్‌లో నమోదైంది. తగిన బృందాన్ని గుర్తించేందుకు, వరద, భూకంపం వంటి ఏ విపత్తో దయచేసి తెలియజేయండి. దయచేసి ఫోన్ నంబర్లను బహిరంగంగా పోస్ట్ చేయవద్దు.",
  },
  review: {
    en: "Your message has been received and will be reviewed by an officer.",
    hi: "आपका संदेश प्राप्त हुआ। एक अधिकारी इसकी समीक्षा करेंगे।",
    te: "మీ సందేశం అందింది. ఒక అధికారి దీన్ని పరిశీలిస్తారు.",
  },
  unclear: {
    en: "This is the Pehara Disaster Response Desk. To register a report, please reply with the nature of the emergency, the location and the number of people affected. Please do not post phone numbers publicly.",
    hi: "यह पहरा आपदा सहायता केंद्र है। रिपोर्ट दर्ज करने के लिए कृपया घटना का विवरण, स्थान और प्रभावित लोगों की संख्या लिखकर उत्तर दें। कृपया फ़ोन नंबर सार्वजनिक रूप से न लिखें।",
    te: "ఇది పహారా విపత్తు సహాయ కేంద్రం. రిపోర్ట్ నమోదు కోసం దయచేసి సంఘటన వివరాలు, ప్రదేశం, బాధితుల సంఖ్య తెలియజేయండి. దయచేసి ఫోన్ నంబర్లను బహిరంగంగా పోస్ట్ చేయవద్దు.",
  },
  count: {
    en: "Your report has been registered with the rescue desk. Please reply with the number of people affected so that suitable assistance can be arranged. Please do not post phone numbers publicly.",
    hi: "आपकी रिपोर्ट कंट्रोल रूम में दर्ज कर ली गई है। उचित सहायता की व्यवस्था के लिए कृपया प्रभावित लोगों की संख्या लिखकर उत्तर दें। कृपया फ़ोन नंबर सार्वजनिक रूप से न लिखें।",
    te: "మీ రిపోర్ట్ కంట్రోల్ రూమ్‌లో నమోదైంది. తగిన సహాయం ఏర్పాటు కోసం దయచేసి బాధితుల సంఖ్యను తెలియజేయండి. దయచేసి ఫోన్ నంబర్లను బహిరంగంగా పోస్ట్ చేయవద్దు.",
  },
  spot: {
    en: "Your message has been received. To identify the correct location, please reply with the area or nearest landmark. Please do not post phone numbers publicly.",
    hi: "आपका संदेश प्राप्त हुआ। सही स्थान की पहचान के लिए कृपया अपना इलाका या निकटतम पहचान-स्थल लिखकर उत्तर दें। कृपया फ़ोन नंबर सार्वजनिक रूप से न लिखें।",
    te: "మీ సందేశం అందింది. సరైన ప్రదేశాన్ని గుర్తించేందుకు దయచేసి ప్రాంతం లేదా సమీప గుర్తును తెలియజేయండి. దయచేసి ఫోన్ నంబర్లను బహిరంగంగా పోస్ట్ చేయవద్దు.",
  },
  // These say who looks at the report next. They must not promise that help is coming: nobody has decided that yet.
  received: {
    en: "Your report has been registered with the rescue desk and will be reviewed by an officer to arrange assistance. Meanwhile, please remain in the safest place available and conserve your phone battery.",
    hi: "आपकी रिपोर्ट कंट्रोल रूम में दर्ज कर ली गई है। सहायता की व्यवस्था हेतु एक अधिकारी इसकी समीक्षा करेंगे। तब तक कृपया सबसे सुरक्षित स्थान पर रहें और फ़ोन की बैटरी बचाएँ।",
    te: "మీ రిపోర్ట్ కంట్రోల్ రూమ్‌లో నమోదైంది. సహాయం ఏర్పాటు కోసం ఒక అధికారి దీన్ని పరిశీలిస్తారు. అప్పటివరకు దయచేసి సురక్షితమైన ప్రదేశంలో ఉండండి, ఫోన్ బ్యాటరీని ఆదా చేయండి.",
  },
  flooded: {
    en: "Your report has been registered with the rescue desk and will be reviewed by an officer to arrange assistance. Meanwhile, please move to a higher floor, avoid electrical items and conserve your phone battery.",
    hi: "आपकी रिपोर्ट कंट्रोल रूम में दर्ज कर ली गई है। सहायता की व्यवस्था हेतु एक अधिकारी इसकी समीक्षा करेंगे। तब तक कृपया ऊपर की मंज़िल पर जाएँ, बिजली के उपकरणों से दूर रहें और फ़ोन की बैटरी बचाएँ।",
    te: "మీ రిపోర్ట్ కంట్రోల్ రూమ్‌లో నమోదైంది. సహాయం ఏర్పాటు కోసం ఒక అధికారి దీన్ని పరిశీలిస్తారు. అప్పటివరకు దయచేసి పై అంతస్తుకు వెళ్లండి, విద్యుత్ పరికరాలకు దూరంగా ఉండండి, ఫోన్ బ్యాటరీని ఆదా చేయండి.",
  },
  closed: { en: "The desk closed your report. If you still need help, write to us again.", hi: "कंट्रोल रूम ने आपकी रिपोर्ट बंद कर दी है। अगर अब भी मदद चाहिए तो फिर लिखें।", te: "కంట్రోల్ రూమ్ మీ రిపోర్ట్‌ను ముగించింది. ఇంకా సహాయం కావాలంటే మళ్లీ రాయండి." },
};
const real = { en: "If life is in danger, call 112.", hi: "जान को खतरा हो तो 112 पर कॉल करें।", te: "ప్రాణాపాయం ఉంటే 112 కు కాల్ చేయండి." };
// A public reply must not show where somebody is, or that their home is being emptied.
const open: Partial<Record<Line, Record<Lang, string>>> = {
  where: { en: "We saw your post, but not the place. Reply with the area or nearest landmark. Do not post phone numbers.", hi: "आपकी पोस्ट मिली, लेकिन जगह पता नहीं चली। इलाका या पास की पहचान वाली जगह लिखें। फ़ोन नंबर न लिखें।", te: "మీ పోస్ట్ చూశాము, కానీ స్థలం తెలియలేదు. ప్రాంతం లేదా దగ్గరలోని గుర్తు రాయండి. ఫోన్ నంబర్లు పెట్టకండి." },
  got: { en: "Your post reached the rescue desk.", hi: "आपकी पोस्ट कंट्रोल रूम तक पहुँच गई है।", te: "మీ పోస్ట్ కంట్రోల్ రూమ్‌కు చేరింది." },
};
open.closer = open.got;
const direct = { en: "Please share further details by direct message.", hi: "कृपया अन्य जानकारी DM में भेजें।", te: "దయచేసి ఇతర వివరాలను DM ద్వారా పంపండి." };
// The answers to tagged posts and direct messages speak formally, so their last line does too.
const formal = new Set<Line>(["askAll", "askPlace", "askCount", "joined", "review", "unclear", "count", "spot", "received", "flooded", "nature", "cause", "askNature", "askCause"]);
const risk = { en: "If life is at risk, please call 112.", hi: "जान को ख़तरा हो तो कृपया 112 पर कॉल करें।", te: "ప్రాణాపాయం ఉంటే దయచేసి 112 కు కాల్ చేయండి." };

export function say(line: Line, lang: Lang, facts: { place?: string; crew?: string; demo?: boolean; then?: Line; open?: boolean; dm?: boolean; bare?: boolean }): string | null { // bare: 112 was already named in this talk
  if (facts.open && !["where", "closer", "got", "person", "unclear", "count", "spot", "received", "flooded", "review", "nature", "cause"].includes(line)) return null;
  if (line === "tips") return lines.tips[lang]; // the message before it already says to call 112
  const text = ((facts.open && open[line]) || lines[line])[lang].replace("{place}", facts.place || "…").replace("{crew}", facts.crew || "…");
  return [text, facts.then && !facts.open && lines[facts.then][lang], facts.dm && direct[lang], !facts.bare && (formal.has(line) ? risk : real)[lang]].filter(Boolean).join(facts.open ? " " : "\n\n");
}
