import { Language } from '../types';

export interface LangOption {
  code: Language;
  label: string;
  native: string;
  flag: string;
  nativeOffline?: boolean;
}

export const LANG_OPTIONS: LangOption[] = [
  { code: 'en', label: 'English', native: 'English', flag: 'EN', nativeOffline: true },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी', flag: 'HI', nativeOffline: true },
  { code: 'pa', label: 'Punjabi', native: 'ਪੰਜਾਬੀ', flag: 'PA', nativeOffline: true },
  { code: 'mr', label: 'Marathi', native: 'मराठी', flag: 'MR', nativeOffline: true },
  { code: 'bho', label: 'Bhojpuri', native: 'भोजपुरी', flag: 'BHO', nativeOffline: true },
  { code: 'gu', label: 'Gujarati', native: 'ગુજરાતી', flag: 'GU' },
  { code: 'bn', label: 'Bengali', native: 'বাংলা', flag: 'BN' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்', flag: 'TA' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు', flag: 'TE' },
  { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ', flag: 'KN' },
  { code: 'ml', label: 'Malayalam', native: 'മലയാളം', flag: 'ML' },
  { code: 'or', label: 'Odia', native: 'ଓଡ଼ିଆ', flag: 'OR' },
  { code: 'ur', label: 'Urdu', native: 'اردو', flag: 'UR' },
];

export const VALID_LANG_CODES = new Set<string>(LANG_OPTIONS.map((o) => o.code));

type NativeLang = 'hi' | 'pa' | 'mr' | 'bho';
const NATIVE_LANGS = new Set<string>(['hi', 'pa', 'mr', 'bho']);

// Native 4-indic-language offline dictionary covering all 25 pages, portals, tabs, placeholders & controls
export const PHRASE_MAP: Record<string, Record<NativeLang, string>> = {
  // Brand & Top Navbar
  'Smart Kisan App': { hi: 'स्मार्ट किसान साथी', pa: 'ਸਮਾਰਟ ਕਿਸਾਨ ਸਾਥੀ', mr: 'स्मार्ट शेतकरी साथी', bho: 'स्मार्ट किसान साथी' },
  'Home': { hi: 'होम', pa: 'ਘਰ', mr: 'मुख्यपृष्ठ', bho: 'होम' },
  'My Farm': { hi: 'मेरा खेत', pa: 'ਮੇਰਾ ਖੇਤ', mr: 'माझे शेत', bho: 'हमर खेत' },
  'Crop & Care': { hi: 'फसल और मौसम', pa: 'ਫ਼ਸਲ ਅਤੇ ਮੌਸਮ', mr: 'पीक व हवामान', bho: 'फसल अउर मौसम' },
  'Harvest & Sell': { hi: 'कटाई और मंडी', pa: 'ਵਾਢੀ ਅਤੇ ਮੰਡੀ', mr: 'कापणी व बाजार', bho: 'कटाई अउर मंडी' },
  'Shop & Help': { hi: 'दुकान और मदद', pa: 'ਦੁਕਾਨ ਅਤੇ ਮਦਦ', mr: 'दुकान व मदत', bho: 'दुकान अउर मदद' },
  'Ask AI': { hi: 'बोलकर पूछें', pa: 'ਬੋਲ ਕੇ ਪੁੱਛੋ', mr: 'बोलून विचारा', bho: 'बोल के पूछीं' },
  'Login': { hi: 'लॉगिन', pa: 'ਲੌਗਇਨ', mr: 'लॉगिन', bho: 'लॉगिन' },
  'All Farming Tools': { hi: 'सभी किसान सुविधाएँ', pa: 'ਸਾਰੇ ਖੇਤੀ ਟੂਲ', mr: 'सर्व शेती साधने', bho: 'सभ खेती सुविधा' },
  '3D GPS': { hi: '3D मैप', pa: '3D ਨਕਸ਼ਾ', mr: '3D नकाशा', bho: '3D नक्शा' },

  // Nav Dropdown Titles & Descriptions
  '3D Khet & GPS View': { hi: '3D खेत और GPS व्यू', pa: '3D ਖੇਤ ਤੇ GPS ਵਿਊ', mr: '3D शेत व GPS दृश्य', bho: '3D खेत अउर GPS व्यू' },
  'Satellite map, crop & sowing progress': { hi: 'सैटेलाइट मैप, फसल और बुवाई स्थिति', pa: 'ਸੈਟੇਲਾਈਟ ਨਕਸ਼ਾ, ਫ਼ਸਲ ਤੇ ਬਿਜਾਈ ਸਥਿਤੀ', mr: 'सॅटेलाइट नकाशा, पीक व पेरणी स्थिती', bho: 'सैटेलाइट मैप, फसल अउर बुआई स्थिति' },
  'GPS Fields Measure': { hi: 'GPS खेत मापन (क्षेत्रफल/दूरी)', pa: 'GPS ਖੇਤ ਮਾਪ (ਖੇਤਰਫਲ/ਦੂਰੀ)', mr: 'GPS शेत मोजमाप (क्षेत्र/अंतर)', bho: 'GPS खेत नापी (रकबा/दूरी)' },
  'Map, AreaGPS, DistanceGPS & Manual': { hi: 'सैटेलाइट मैप, क्षेत्रफल व दूरी', pa: 'ਨਕਸ਼ਾ, ਖੇਤਰਫਲ ਤੇ ਦੂਰੀ', mr: 'नकाशा, क्षेत्र व अंतर', bho: 'सैटेलाइट मैप, रकबा अउर दूरी' },
  'GeoPulse Timeline': { hi: 'जियोपल्स लोकेशन टाइमलाइन', pa: 'ਜੀਓਪਲਸ ਲੋਕੇਸ਼ਨ ਟਾਈਮਲਾਈਨ', mr: 'जिओपल्स लोकेशन टाइमलाइन', bho: 'जियोपल्स लोकेशन टाइमलाइन' },
  'Stays, trips, GPX/GeoJSON & weather': { hi: 'खेत-मंडी यात्रा, दूरी व रिकॉर्ड', pa: 'ਖੇਤ-ਮੰਡੀ ਯਾਤਰਾ, ਦੂਰੀ ਤੇ ਰਿਕਾਰਡ', mr: 'शेत-बाजार प्रवास, अंतर व नोंदी', bho: 'खेत-मंडी यात्रा, दूरी अउर रिकॉर्ड' },
  'Soil Health Test': { hi: 'मिट्टी जाँच (SHC)', pa: 'ਮਿੱਟੀ ਜਾਂਚ (SHC)', mr: 'माती तपासणी (SHC)', bho: 'माटी जाँच (SHC)' },
  'NPK, pH, fertility & photo check': { hi: 'NPK, pH और फोटो जाँच', pa: 'NPK, pH ਤੇ ਫੋਟੋ ਜਾਂਚ', mr: 'NPK, pH व फोटो तपासणी', bho: 'NPK, pH अउर फोटो जाँच' },
  'My Profile & Plots': { hi: 'मेरी प्रोफ़ाइल व खेत', pa: 'ਮੇਰੀ ਪ੍ਰੋਫਾਈਲ ਤੇ ਖੇਤ', mr: 'माझी प्रोफाइल व शेते', bho: 'हमर प्रोफाइल अउर खेत' },
  'Add farms, ownership & crop history': { hi: 'खेत जोड़ें और पुराना रिकॉर्ड देखें', pa: 'ਖੇਤ ਜੋੜੋ ਤੇ ਪੁਰਾਣਾ ਰਿਕਾਰਡ ਵੇਖੋ', mr: 'शेत जोडा व जुन्या नोंदी पहा', bho: 'खेत जोड़ीं अउर पुरान रिकॉर्ड देखीं' },
  'Crop Planner & Profit': { hi: 'सही फसल चुनें', pa: 'ਸਹੀ ਫ਼ਸਲ ਚੁਣੋ', mr: 'योग्य पीक निवडा', bho: 'सही फसल चुनीं' },
  'Best crop, yield & profit estimate': { hi: 'मौसम अनुसार लाभदायक फसल', pa: 'ਮੌਸਮ ਅਨੁਸਾਰ ਲਾਹੇਵੰਦ ਫ਼ਸਲ', mr: 'हवामानानुसार फायदेशीर पीक', bho: 'मौसम अनुसार फायदेमंद फसल' },
  'Seeds & Fertilizer Calc': { hi: 'बीज व खाद कैलकुलेटर', pa: 'ਬੀਜ ਤੇ ਖਾਦ ਕੈਲਕੁਲੇਟਰ', mr: 'बियाणे व खत कॅल्क्युलेटर', bho: 'बीज अउर खाद कैलकुलेटर' },
  'Urea/DAP bags, MRP & spray dose': { hi: 'यूरिया/DAP बोरी व सही मात्रा', pa: 'ਯੂਰੀਆ/DAP ਬੋਰੀ ਤੇ ਸਹੀ ਮਾਤਰਾ', mr: 'युरिया/DAP पोती व योग्य मात्रा', bho: 'यूरिया/DAP बोरी अउर सही मात्रा' },
  'Live Weather & Alerts': { hi: 'ताज़ा मौसम व अलर्ट', pa: 'ਤਾਜ਼ਾ ਮੌਸਮ ਤੇ ਅਲਰਟ', mr: 'ताजे हवामान व अलर्ट', bho: 'ताजा मौसम अउर अलर्ट' },
  '15-day rain, frost & spray timing': { hi: '15-दिन बारिश, पाला व छिड़काव समय', pa: '15-ਦਿਨ ਮੀਂਹ, ਕੋਹਰਾ ਤੇ ਸਪ੍ਰੇ ਸਮਾਂ', mr: '15-दिवस पाऊस, थंडी व फवारणी वेळ', bho: '15-दिन बारिश, पाला अउर छिड़काव समय' },
  'Disease Camera AI (+Rice)': { hi: 'फसल रोग कैमरा (+धान AI)', pa: 'ਫ਼ਸਲ ਰੋਗ ਕੈਮਰਾ (+ਝੋਨਾ AI)', mr: 'पीक रोग कॅमेरा (+भात AI)', bho: 'फसल रोग कैमरा (+धान AI)' },
  'Rice 92.5% CV + PlantDoc 28 classes': { hi: 'धान व 39 फसल रोग पहचानें', pa: 'ਝੋਨਾ ਤੇ 39 ਫ਼ਸਲ ਰੋਗ ਪਛਾਣੋ', mr: 'भात व 39 पीक रोग ओळखा', bho: 'धान अउर 39 फसल रोग पहचानीं' },
  'Wheat Head Counter': { hi: 'गेहूँ बाली गिनती व उपज', pa: 'ਕਣਕ ਸਿੱਟਾ ਗਿਣਤੀ ਤੇ ਝਾੜ', mr: 'गहू ओंब्या मोजणी व उत्पादन', bho: 'गेंहूँ बाली गिनती अउर उपज' },
  'Grayscale detection, yield & IoU eval': { hi: 'बाली गिनें व उपज अनुमान लगाएं', pa: 'ਸਿੱਟੇ ਗਿਣੋ ਤੇ ਝਾੜ ਦਾ ਅੰਦਾਜ਼ਾ ਲਗਾਓ', mr: 'ओंब्या मोजा व उत्पादनाचा अंदाज घ्या', bho: 'बाली गिनीं अउर उपज अनुमान लगाईं' },
  'Pest & Weed Guide': { hi: 'कीट व खरपतवार', pa: 'ਕੀੜੇ ਤੇ ਨਦੀਨ', mr: 'कीड व तण मार्गदर्शन', bho: 'कीड़ा अउर घास उपाय' },
  'Identify pests & organic/spray control': { hi: 'कीड़े पहचानें और उपाय पाएं', pa: 'ਕੀੜੇ ਪਛਾਣੋ ਤੇ ਉਪਾਅ ਪਾਓ', mr: 'कीड ओळखा व उपाय मिळवा', bho: 'कीड़ा पहचानीं अउर उपाय पाईं' },
  'Water & Irrigation': { hi: 'सिंचाई सलाह', pa: 'ਸਿੰਚਾਈ ਸਲਾਹ', mr: 'सिंचन सल्ला', bho: 'सिंचाई सलाह' },
  'Moisture schedule & drip tips': { hi: 'कब और कितना पानी दें', pa: 'ਕਦੋਂ ਤੇ ਕਿੰਨਾ ਪਾਣੀ ਦੇਣਾ ਹੈ', mr: 'केव्हा व किती पाणी द्यावे', bho: 'कब अउर केतना पानी दीं' },
  'Live Bori Box Counter': { hi: 'बोरी गिनती कैमरा', pa: 'ਬੋਰੀ ਗਿਣਤੀ ਕੈਮਰਾ', mr: 'पोती मोजणी कॅमेरा', bho: 'बोरी गिनती कैमरा' },
  'Count sacks & check grain grade': { hi: 'कैमरा से बोरी गिनें और भाव जोड़ें', pa: 'ਕੈਮਰੇ ਨਾਲ ਬੋਰੀ ਗਿਣੋ ਤੇ ਭਾਅ ਜੋੜੋ', mr: 'कॅमेऱ्याने पोती मोजा व दर जोडा', bho: 'कैमरा से बोरी गिनीं अउर भाव जोड़ीं' },
  'Mandi Prices & Profit': { hi: 'मंडी भाव व मुनाफ़ा', pa: 'ਮੰਡੀ ਭਾਅ ਤੇ ਮੁਨਾਫ਼ਾ', mr: 'बाजारभाव व नफा', bho: 'मंडी भाव अउर मुनाफा' },
  'MSP, rates & net selling profit': { hi: 'कहाँ बेचें ताकि ज़्यादा मुनाफ़ा हो', pa: 'ਕਿੱਥੇ ਵੇਚੋ ਤਾਂ ਵੱਧ ਮੁਨਾਫ਼ਾ ਹੋਵੇ', mr: 'कोठे विकाल तर जास्त नफा मिळेल', bho: 'कहाँ बेचीं जेसे ज्यादा मुनाफा हो' },
  'Cold Storage & Transport': { hi: 'कोल्ड स्टोरेज व भाड़ा', pa: 'ਕੋਲਡ ਸਟੋਰੇਜ ਤੇ ਕਿਰਾਇਆ', mr: 'कोल्ड स्टोरेज व वाहतूक', bho: 'कोल्ड स्टोरेज अउर भाड़ा' },
  'Nearby warehouses & freight cost': { hi: 'गोदाम बुकिंग व किराया अनुमान', pa: 'ਗੋਦਾਮ ਬੁਕਿੰਗ ਤੇ ਕਿਰਾਇਆ ਅੰਦਾਜ਼ਾ', mr: 'गोदाम बुकिंग व भाडे अंदाज', bho: 'गोदाम बुकिंग अउर किराया अनुमान' },
  'Export & QR Code': { hi: 'निर्यात व QR कोड', pa: 'ਨਿਰਯਾਤ ਤੇ QR ਕੋਡ', mr: 'निर्यात व QR कोड', bho: 'निर्यात अउर QR कोड' },
  'Batch QR cards & export checklist': { hi: 'माल की पहचान QR और निर्यात गाइड', pa: 'ਮਾਲ ਦੀ ਪਛਾਣ QR ਤੇ ਨਿਰਯਾਤ ਗਾਈਡ', mr: 'माल ओळख QR व निर्यात मार्गदर्शिका', bho: 'माल के पहचान QR अउर निर्यात गाइड' },
  'Veridian Trace (APK)': { hi: 'वेरिडियन ट्रेस (APK पोर्टल)', pa: 'ਵੇਰੀਡੀਅਨ ਟ੍ਰੇਸ (APK ਪੋਰਟਲ)', mr: 'व्हेरिडियन ट्रेस (APK पोर्टल)', bho: 'वेरिडियन ट्रेस (APK पोर्टल)' },
  'GS1, 7 Custody Events, GACP & ZK': { hi: 'GS1 QR, कस्टडी चेन व ब्लॉकचेन', pa: 'GS1 QR, ਕਸਟਡੀ ਚੇਨ ਤੇ ਬਲਾਕਚੇਨ', mr: 'GS1 QR, कस्टडी चेन व ब्लॉकचेन', bho: 'GS1 QR, कस्टडी चेन अउर ब्लॉकचेन' },
  'Buy Seeds & Khad': { hi: 'खाद व बीज खरीदें', pa: 'ਖਾਦ ਤੇ ਬੀਜ ਖਰੀਦੋ', mr: 'खते व बियाणे खरेदी', bho: 'खाद अउर बीज खरीदीं' },
  'Online order certified agri inputs': { hi: 'असली बीज, खाद और दवा ऑनलाइन', pa: 'ਅਸਲੀ ਬੀਜ, ਖਾਦ ਤੇ ਦਵਾਈ ਆਨਲਾਈਨ', mr: 'प्रमाणित बियाणे, खते व औषधे ऑनलाईन', bho: 'असली बीज, खाद अउर दवाई ऑनलाइन' },
  'Verified Vendors': { hi: 'नज़दीकी विक्रेता', pa: 'ਨੇੜਲੇ ਵਿਕਰੇਤਾ', mr: 'प्रमाणित विक्रेते', bho: 'नजदीकी दुकानदार' },
  'Direct call, WhatsApp & bulk quote': { hi: 'दुकानदार से सीधा संपर्क करें', pa: 'ਦੁਕਾਨਦਾਰ ਨਾਲ ਸਿੱਧਾ ਸੰਪਰਕ ਕਰੋ', mr: 'विक्रेत्याशी थेट संपर्क साधा', bho: 'दुकानदार से सीधा संपर्क करीं' },
  'Tractor & Labour': { hi: 'ट्रैक्टर व मज़दूर', pa: 'ਟਰੈਕਟਰ ਤੇ ਮਜ਼ਦੂਰ', mr: 'ट्रॅक्टर व मजूर', bho: 'ट्रैक्टर अउर मजदूर' },
  'Book machinery, drone & tasks': { hi: 'मशीन किराए पर लें व काम लिखें', pa: 'ਮਸ਼ੀਨ ਕਿਰਾਏ ਤੇ ਲਓ ਤੇ ਕੰਮ ਲਿਖੋ', mr: 'यंत्रे भाड्याने घ्या व कामे नोंदवा', bho: 'मशीन भाड़ा पर लीं अउर काम लिखीं' },
  'Schemes, KCC & Ledger': { hi: 'योजना, KCC व खाता', pa: 'ਸਕੀਮਾਂ, KCC ਤੇ ਖਾਤਾ', mr: 'योजना, KCC व खाते', bho: 'योजना, KCC अउर खाता' },
  'PM-KISAN, insurance & expenses': { hi: 'खर्च-कमाई और सरकारी योजनाएं', pa: 'ਖਰਚ-ਆਮਦਨ ਤੇ ਸਰਕਾਰੀ ਸਕੀਮਾਂ', mr: 'खर्च-उत्पन्न व सरकारी योजना', bho: 'खर्चा-कमाई अउर सरकारी योजना' },
  'FPO & Farmer Help': { hi: 'FPO व किसान समूह', pa: 'FPO ਤੇ ਕਿਸਾਨ ਸਮੂਹ', mr: 'FPO व शेतकरी गट', bho: 'FPO अउर किसान समूह' },
  'Community tips & bulk group deals': { hi: 'किसानों से जुड़ें व समूह बिक्री', pa: 'ਕਿਸਾਨਾਂ ਨਾਲ ਜੁੜੋ ਤੇ ਸਮੂਹ ਵਿਕਰੀ', mr: 'शेतकऱ्यांशी जोडा व गट विक्री', bho: 'किसानन से जुड़ीं अउर समूह बिक्री' },
  'AI Voice Assistant': { hi: 'बोलकर पूछें (AI)', pa: 'ਬੋਲ ਕੇ ਪੁੱਛੋ (AI)', mr: 'बोलून विचारा (AI)', bho: 'बोल के पूछीं (AI)' },
  'Ask farming questions in Hindi': { hi: 'अपनी भाषा में बोलकर सलाह लें', pa: 'ਆਪਣੀ ਭਾਸ਼ਾ ਵਿੱਚ ਬੋਲ ਕੇ ਸਲਾਹ ਲਓ', mr: 'तुमच्या भाषेत बोलून सल्ला घ्या', bho: 'अपना भाषा में बोल के सलाह लीं' },

  // Hero & Home
  'Namaste Kisan! Everything for your farm in one place.': {
    hi: 'नमस्ते किसान! आपकी खेती के लिए सब कुछ एक जगह।',
    pa: 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਕਿਸਾਨ! ਤੁਹਾਡੀ ਖੇਤੀ ਲਈ ਸਭ ਕੁਝ ਇੱਕ ਥਾਂ।',
    mr: 'नमस्कार शेतकरी! तुमच्या शेतीसाठी सर्व काही एकाच ठिकाणी।',
    bho: 'प्रणाम किसान भाई! राउर खेती खातिर सभ कुछ एकहि जगह।',
  },
  'Check soil, pick the best crop, scan leaf diseases, count bori sacks, measure exact Bigha, and compare mandi profits — simple, fast & bilingual.': {
    hi: 'मिट्टी की जाँच, सही फसल, पत्ती रोग स्कैन, बोरी गिनती, बीघा माप और मंडी भाव — सब कुछ आसान भाषा में।',
    pa: 'ਮਿੱਟੀ ਦੀ ਜਾਂਚ, ਵਧੀਆ ਫ਼ਸਲ, ਪੱਤੀ ਰੋਗ ਸਕੈਨ, ਬੋਰੀ ਗਿਣਤੀ, ਬਿੱਘਾ ਮਾਪ ਅਤੇ ਮੰਡੀ ਭਾਅ — ਸਭ ਆਸਾਨ ਭਾਸ਼ਾ ਵਿੱਚ।',
    mr: 'माती तपासणी, योग्य पीक, पान रोग स्कॅन, पोती मोजणी, क्षेत्रफळ मोजमाप व बाजारभाव — सर्व सोप्या भाषेत.',
    bho: 'माटी जाँच, सही फसल, पत्ता रोग स्कैन, बोरी गिनती, बीघा नाप अउर मंडी भाव — सभ कुछ आसान भाषा में।',
  },
  '3D Khet & GPS': { hi: '3D खेत / GPS', pa: '3D ਖੇਤ / GPS', mr: '3D शेत / GPS', bho: '3D खेत / GPS' },
  'Scan Disease': { hi: 'रोग पहचानें', pa: 'ਰੋਗ ਪਛਾਣੋ', mr: 'रोग ओळखा', bho: 'रोग पहचानीं' },
  'Count Bori': { hi: 'बोरी गिनें', pa: 'ਬੋਰੀ ਗਿਣੋ', mr: 'पोती मोजा', bho: 'बोरी गिनीं' },
  'Measure Bigha': { hi: 'बीघा नापें', pa: 'ਬਿੱਘਾ ਮਾਪੋ', mr: 'क्षेत्रफळ मोजा', bho: 'बीघा नापीं' },
  'Find Any Tool Instantly': { hi: 'कोई भी सुविधा तुरंत खोजें', pa: 'ਕੋਈ ਵੀ ਸਹੂਲਤ ਤੁਰੰਤ ਲੱਭੋ', mr: 'कोणतेही साधन लगेच शोधा', bho: 'कवनो सुविधा तुरंते खोजीं' },
  'Search: bori, soil, mandi, tractor, KCC…': { hi: 'खोजें: बोरी, मिट्टी, मंडी, ट्रैक्टर, KCC…', pa: 'ਖੋਜੋ: ਬੋਰੀ, ਮਿੱਟੀ, ਮੰਡੀ, ਟਰੈਕਟਰ, KCC…', mr: 'शोधा: पोती, माती, बाजार, ट्रॅक्टर, KCC…', bho: 'खोजीं: बोरी, माटी, मंडी, ट्रैक्टर, KCC…' },
  '1. My Farm, GPS & Soil': { hi: '1. मेरा खेत, GPS और मिट्टी', pa: '1. ਮੇਰਾ ਖੇਤ, GPS ਅਤੇ ਮਿੱਟੀ', mr: '1. माझे शेत, GPS आणि माती', bho: '1. हमर खेत, GPS अउर माटी' },
  '2. Crop, Weather & Disease Care': { hi: '2. फसल, मौसम और रोग इलाज', pa: '2. ਫ਼ਸਲ, ਮੌਸਮ ਅਤੇ ਰੋਗ ਇਲਾਜ', mr: '2. पीक, हवामान आणि रोग उपचार', bho: '2. फसल, मौसम अउर रोग इलाज' },
  '3. Harvest, Bori & Mandi Sale': { hi: '3. कटाई, बोरी गिनती और मंडी', pa: '3. ਵਾਢੀ, ਬੋਰੀ ਗਿਣਤੀ ਅਤੇ ਮੰਡੀ', mr: '3. कापणी, पोती मोजणी व बाजार', bho: '3. कटाई, बोरी गिनती अउर मंडी' },
  '4. Shop, Tractor, Schemes & AI Help': { hi: '4. दुकान, मशीन, योजना और AI मदद', pa: '4. ਦੁਕਾਨ, ਮਸ਼ੀਨ, ਸਕੀਮਾਂ ਅਤੇ AI ਮਦਦ', mr: '4. दुकान, यंत्र, योजना व AI मदत', bho: '4. दुकान, मशीन, योजना अउर AI मदद' },
  '3D Khet & Satellite': { hi: '3D खेत और सैटेलाइट', pa: '3D ਖੇਤ ਅਤੇ ਸੈਟੇਲਾਈਟ', mr: '3D शेत आणि सॅटेलाइट', bho: '3D खेत अउर सैटेलाइट' },
  'Measure Field (Bigha)': { hi: 'खेत नापें (बीघा / मीटर)', pa: 'ਖੇਤ ਮਾਪੋ (ਬਿੱਘਾ / ਮੀਟਰ)', mr: 'शेत मोजा (मीटर / एकर)', bho: 'खेत नापीं (बीघा / मीटर)' },
  'Soil Health Check': { hi: 'मिट्टी की जाँच', pa: 'ਮਿੱਟੀ ਦੀ ਜਾਂਚ', mr: 'माती आरोग्य तपासणी', bho: 'माटी के जाँच' },
  'My Plots & History': { hi: 'मेरे खेत और रिकॉर्ड', pa: 'ਮੇਰੇ ਖੇਤ ਅਤੇ ਰਿਕਾਰਡ', mr: 'माझी शेते व नोंदी', bho: 'हमर खेत अउर रिकॉर्ड' },
  'Leaf Disease Camera': { hi: 'फसल रोग कैमरा', pa: 'ਫ਼ਸਲ ਰੋਗ ਕੈਮਰਾ', mr: 'पान रोग कॅमेरा', bho: 'फसल रोग कैमरा' },
  'Live Weather & Rain': { hi: 'ताज़ा मौसम व बारिश', pa: 'ਤਾਜ਼ਾ ਮੌਸਮ ਤੇ ਮੀਂਹ', mr: 'ताजे हवामान व पाऊस', bho: 'ताजा मौसम अउर बारिश' },
  'Best Crop Planner': { hi: 'सही फसल चुनें', pa: 'ਵਧੀਆ ਫ਼ਸਲ ਚੁਣੋ', mr: 'योग्य पीक निवडा', bho: 'सही फसल चुनीं' },
  'Seeds & Khad Calc': { hi: 'बीज व खाद कैलकुलेटर', pa: 'ਬੀਜ ਤੇ ਖਾਦ ਕੈਲਕੁਲੇਟਰ', mr: 'बियाणे व खत कॅल्क्युलेटर', bho: 'बीज अउर खाद हिसाब' },
  'Smart Irrigation': { hi: 'कब दें पानी (सिंचाई)', pa: 'ਸਿੰਚਾਈ ਸਲਾਹ', mr: 'स्मार्ट सिंचन', bho: 'सिंचाई सलाह' },
  'Live Bori Counter': { hi: 'बोरी गिनती कैमरा', pa: 'ਬੋਰੀ ਗਿਣਤੀ ਕੈਮਰਾ', mr: 'पोती मोजणी कॅमेरा', bho: 'बोरी गिनती कैमरा' },
  'Storage & Transport': { hi: 'गोदाम व ट्रांसपोर्ट', pa: 'ਗੋਦਾਮ ਤੇ ਟਰਾਂਸਪੋਰਟ', mr: 'गोदाम व वाहतूक', bho: 'गोदाम अउर गाड़ी' },
  'Online Agri Store': { hi: 'खाद व बीज दुकान', pa: 'ਖਾਦ ਤੇ ਬੀਜ ਦੁਕਾਨ', mr: 'ऑनलाईन कृषी दुकान', bho: 'खाद अउर बीज दुकान' },
  'FPO & Farmer Group': { hi: 'FPO व किसान समूह', pa: 'FPO ਤੇ ਕਿਸਾਨ ਸਮੂਹ', mr: 'FPO व शेतकरी गट', bho: 'FPO अउर किसान समूह' },
  'Ask AI (Voice)': { hi: 'बोलकर पूछें (AI)', pa: 'ਬੋਲ ਕੇ ਪੁੱਛੋ (AI)', mr: 'बोलून विचारा (AI)', bho: 'बोल के पूछीं (AI)' },

  // KPIs & Weather Strip
  'Live GPS Weather Prediction & Alerts': { hi: 'आपके GPS का ताज़ा मौसम और अलर्ट', pa: 'ਤੁਹਾਡੇ GPS ਦਾ ਤਾਜ਼ਾ ਮੌਸਮ ਤੇ ਅਲਰਟ', mr: 'तुमच्या GPS चे ताजे हवामान व अलर्ट', bho: 'राउर GPS के ताजा मौसम अउर अलर्ट' },
  'Set GPS for Weather': { hi: 'GPS चुनें', pa: 'GPS ਚੁਣੋ', mr: 'GPS निवडा', bho: 'GPS चुनीं' },
  '15-Day Forecast →': { hi: '15-दिन मौसम →', pa: '15-ਦਿਨ ਮੌਸਮ →', mr: '15-दिवसांचा अंदाज →', bho: '15-दिन मौसम →' },
  'No Severe Weather Alerts': { hi: 'मौसम सामान्य', pa: 'ਮੌਸਮ ਆਮ ਹੈ', mr: 'हवामान सामान्य', bho: 'मौसम ठीक बा' },
  'Soil Health': { hi: 'मिट्टी स्वास्थ्य', pa: 'ਮਿੱਟੀ ਸਿਹਤ', mr: 'माती आरोग्य', bho: 'माटी के सेहत' },
  'Best Net Mandi Price': { hi: 'सबसे बढ़िया शुद्ध भाव', pa: 'ਵਧੀਆ ਸ਼ੁੱਧ ਭਾਅ', mr: 'सर्वोत्तम निव्वळ भाव', bho: 'सबसे बढ़िया भाव' },
  'Net Farm Balance': { hi: 'शुद्ध खेती बैलेंस', pa: 'ਸ਼ੁੱਧ ਖੇਤੀ ਬਕਾਇਆ', mr: 'निव्वळ शेती शिल्लक', bho: 'खेती के शुद्ध बचत' },
  'Income': { hi: 'कमाई', pa: 'ਆਮਦਨ', mr: 'उत्पन्न', bho: 'कमाई' },
  'Active Crop': { hi: 'सक्रिय फसल', pa: 'ਮੌਜੂਦਾ ਫ਼ਸਲ', mr: 'सध्याचे पीक', bho: 'मौजूदा फसल' },
  'Season Revenue vs Cost Overview': { hi: 'सीज़न कमाई और खर्च ग्राफ़', pa: 'ਸੀਜ਼ਨ ਆਮਦਨ ਅਤੇ ਖਰਚ ਗ੍ਰਾਫ਼', mr: 'हंगामी उत्पन्न व खर्च तक्ता', bho: 'सीजन कमाई अउर खर्चा ग्राफ' },

  // 3D Portal & Machinery
  '1. GPS Farm Digital Twin': { hi: '1. GPS खेत डिजिटल ट्विन', pa: '1. GPS ਖੇਤ ਡਿਜੀਟਲ ਟਵਿਨ', mr: '1. GPS शेत डिजिटल ट्विन', bho: '1. GPS खेत डिजिटल ट्विन' },
  '2. 3D Growth, Harvest & Soil Roots': { hi: '2. 3D बढ़त, कटाई व मिट्टी-जड़ें', pa: '2. 3D ਵਾਧਾ, ਵਾਢੀ ਤੇ ਮਿੱਟੀ-ਜੜ੍ਹਾਂ', mr: '2. 3D वाढ, कापणी व माती-मुळे', bho: '2. 3D बढ़त, कटाई अउर माटी-जड़' },
  '3. 3D Machinery & Live Combine': { hi: '3. 3D मशीनरी और लाइव कंबाइन', pa: '3. 3D ਮਸ਼ੀਨਰੀ ਤੇ ਲਾਈਵ ਕੰਬਾਈਨ', mr: '3. 3D यंत्रे व लाईव्ह कम्बाईन', bho: '3. 3D मशीनरी अउर लाइव कंबाइन' },
  '4. 3D Disease & Pest': { hi: '4. 3D रोग और कीट', pa: '4. 3D ਰੋਗ ਅਤੇ ਕੀੜੇ', mr: '4. 3D रोग आणि कीड', bho: '4. 3D रोग अउर कीड़ा' },
  '5. 3D Smart Simulator': { hi: '5. 3D स्मार्ट सिम्युलेटर', pa: '5. 3D ਸਮਾਰਟ ਸਿਮੂਲੇਟਰ', mr: '5. 3D स्मार्ट सिम्युलेटर', bho: '5. 3D स्मार्ट सिम्युलेटर' },
  '3D Farm Layout, Pump & Records': { hi: '3D खेत लेआउट, पंप और रिकॉर्ड', pa: '3D ਖੇਤ ਲੇਆਊਟ, ਪੰਪ ਤੇ ਰਿਕਾਰਡ', mr: '3D शेत रचना, पंप व नोंदी', bho: '3D खेत नक्शा, पंप अउर रिकॉर्ड' },
  '3D Growth, Harvest & Soil Roots': { hi: '3D बढ़त, कटाई व मिट्टी-जड़ें', pa: '3D ਵਾਧਾ, ਵਾਢੀ ਤੇ ਮਿੱਟੀ-ਜੜ੍ਹਾਂ', mr: '3D वाढ, कापणी व माती-मुळे', bho: '3D बढ़त, कटाई अउर माटी-जड़' },
  '3D Machinery & Live Combine': { hi: '3D मशीनरी और लाइव कंबाइन', pa: '3D ਮਸ਼ੀਨਰੀ ਤੇ ਲਾਈਵ ਕੰਬਾਈਨ', mr: '3D यंत्रे व लाईव्ह कम्बाईन', bho: '3D मशीनरी अउर लाइव कंबाइन' },
  '3D Disease & Pest': { hi: '3D रोग और कीट', pa: '3D ਰੋਗ ਅਤੇ ਕੀੜੇ', mr: '3D रोग आणि कीड', bho: '3D रोग अउर कीड़ा' },
  '1. Live Combine Harvester (Auto-Cut)': { hi: '1. लाइव कंबाइन हार्वेस्टर (स्वचालित कटाई)', pa: '1. ਲਾਈਵ ਕੰਬਾਈਨ ਹਾਰਵੈਸਟਰ', mr: '1. लाईव्ह कम्बाईन हार्वेस्टर', bho: '1. लाइव कंबाइन हार्वेस्टर' },
  '2. Tractor & Cultivator (Tilling)': { hi: '2. ट्रैक्टर और कल्टीवेटर (जुताई)', pa: '2. ਟਰੈਕਟਰ ਤੇ ਕਲਟੀਵੇਟਰ', mr: '2. ट्रॅक्टर व कल्टिव्हेटर', bho: '2. ट्रैक्टर अउर कल्टीवेटर' },
  '3. Seed Drill (Live Sowing)': { hi: '3. सीड ड्रिल (लाइव बुवाई)', pa: '3. ਸੀਡ ਡ੍ਰਿਲ (ਬਿਜਾਈ)', mr: '3. सीड ड्रिल (पेरणी)', bho: '3. सीड ड्रिल (बुआई)' },
  '4. Boom Sprayer (Wet Coverage)': { hi: '4. बूम स्प्रेयर (दवा छिड़काव)', pa: '4. ਬੂਮ ਸਪ੍ਰੇਅਰ (ਛਿੜਕਾਅ)', mr: '4. बूम स्प्रेयर (फवारणी)', bho: '4. बूम स्प्रेयर (छिड़काव)' },
  'Field Size (UP Pucca Bigha)': { hi: 'खेत का आकार (पक्का बीघा)', pa: 'ਖੇਤ ਦਾ ਆਕਾਰ (ਬਿੱਘਾ)', mr: 'शेताचे क्षेत्रफळ (बिघा)', bho: 'खेत के आकार (पक्का बीघा)' },
  'Crop Type': { hi: 'फसल का प्रकार', pa: 'ਫ਼ਸਲ ਦੀ ਕਿਸਮ', mr: 'पिकाचा प्रकार', bho: 'फसल के प्रकार' },
  'Today Mandi ₹/q': { hi: 'आज का मंडी भाव (₹/क्विंटल)', pa: 'ਅੱਜ ਦਾ ਮੰਡੀ ਭਾਅ (₹/ਕੁਇੰਟਲ)', mr: 'आजचा बाजारभाव (₹/क्विंटल)', bho: 'आज के मंडी भाव (₹/क्विंटल)' },
  'Standing Crop in Khet': { hi: 'खेत में खड़ी फसल', pa: 'ਖੇਤ ਵਿੱਚ ਖੜ੍ਹੀ ਫ਼ਸਲ', mr: 'शेतात उभे पीक', bho: 'खेत में खड़ा फसल' },
  'Disease / Bacteria / Pest Profile': { hi: 'रोग / बैक्टीरिया / कीट जानकारी', pa: 'ਰੋਗ / ਕੀੜੇ ਦੀ ਜਾਣਕਾਰੀ', mr: 'रोग / जिवाणू / कीड माहिती', bho: 'रोग / कीड़ा जानकारी' },
  'Scenario A': { hi: 'विकल्प A', pa: 'ਵਿਕਲਪ A', mr: 'पर्याय A', bho: 'विकल्प A' },
  'Scenario B': { hi: 'विकल्प B', pa: 'ਵਿਕਲਪ B', mr: 'पर्याय B', bho: 'विकल्प B' },

  // Veridian Trace & Blockchain Ledger & Herbs
  'Dashboard': { hi: 'डैशबोर्ड', pa: 'ਡੈਸ਼ਬੋਰਡ', mr: 'डॅशबोर्ड', bho: 'डैशबोर्ड' },
  'Capture & Custody Event': { hi: 'फसल संग्रह व कस्टडी रिकॉर्ड', pa: 'ਫਸਲ ਸੰਗ੍ਰਹਿ ਤੇ ਕਸਟਡੀ ਰਿਕਾਰਡ', mr: 'पीक संकलन व कस्टडी नोंद', bho: 'फसल संग्रह अउर कस्टडी रिकॉर्ड' },
  'Blockchain Ledger': { hi: 'ब्लॉकचेन बहीखाता', pa: 'ਬਲਾਕਚੇਨ ਲੇਜਰ', mr: 'ब्लॉकचेन खातेवही', bho: 'ब्लॉकचेन बहीखाता' },
  'GACP Compliance (18)': { hi: 'GACP मानक जाँच (18)', pa: 'GACP ਮਿਆਰ ਜਾਂਚ (18)', mr: 'GACP मानक तपासणी (18)', bho: 'GACP मानक जाँच (18)' },
  'Scan & Consumer Verify': { hi: 'स्कैन व ग्राहक सत्यापन', pa: 'ਸਕੈਨ ਤੇ ਗਾਹਕ ਤਸਦੀਕ', mr: 'स्कॅन व ग्राहक पडताळणी', bho: 'स्कैन अउर ग्राहक जाँच' },
  'ZK Geofence Proof': { hi: 'ZK जियोफ़ेंस प्रमाण', pa: 'ZK ਜਿਓਫੈਂਸ ਸਬੂਤ', mr: 'ZK जिओफेन्स पुरावा', bho: 'ZK जियोफेंस प्रमाण' },
  'Selected Herb / Botanical Species': { hi: 'चयनित जड़ी-बूटी / औषधीय पौधा', pa: 'ਚੁਣੀ ਹੋਈ ਜੜ੍ਹੀ-ਬੂਟੀ', mr: 'निवडलेली औषधी वनस्पती', bho: 'चुनल जड़ी-बूटी' },
  'Net Quantity *': { hi: 'शुद्ध मात्रा *', pa: 'ਸ਼ੁੱਧ ਮਾਤਰਾ *', mr: 'निव्वळ प्रमाण *', bho: 'शुद्ध मात्रा *' },
  'Collector / Farmer Name *': { hi: 'संग्रहकर्ता / किसान का नाम *', pa: 'ਕਿਸਾਨ ਦਾ ਨਾਮ *', mr: 'शेतकऱ्याचे नाव *', bho: 'किसान के नाम *' },
  'Village / Gram': { hi: 'गाँव / ग्राम', pa: 'ਪਿੰਡ', mr: 'गाव', bho: 'गाँव' },
  'Tehsil / Block': { hi: 'तहसील / ब्लॉक', pa: 'ਤਹਿਸੀਲ / ਬਲਾਕ', mr: 'तालुका', bho: 'तहसील / ब्लॉक' },
  'District / Zila': { hi: 'ज़िला', pa: 'ਜ਼ਿਲ੍ਹਾ', mr: 'जिल्हा', bho: 'जिला' },
  'State & PIN': { hi: 'राज्य और पिनकोड', pa: 'ਰਾਜ ਤੇ ਪਿਨਕੋਡ', mr: 'राज्य व पिनकोड', bho: 'राज्य अउर पिनकोड' },
  'FPO / SHG Name': { hi: 'FPO / स्वयं सहायता समूह', pa: 'FPO / ਸਮੂਹ ਨਾਮ', mr: 'FPO / गटाचे नाव', bho: 'FPO / समूह नाम' },
  'Bigha': { hi: 'बीघा', pa: 'ਬਿੱਘਾ', mr: 'बिघा', bho: 'बीघा' },
  'Biswa': { hi: 'बिसवा / वीशा', pa: 'ਬਿਸਵਾ / ਵੀਸ਼ਾ', mr: 'बिस्वा / गुंठा', bho: 'बिसवा / वीशा' },
  'Custody Event Type (7 stages)': { hi: 'कस्टडी चरण (7 स्टेज)', pa: 'ਕਸਟਡੀ ਪੜਾਅ (7)', mr: 'कस्टडी टप्पा (7)', bho: 'कस्टडी चरण (7)' },
  'Facility / Location': { hi: 'केंद्र / स्थान', pa: 'ਕੇਂਦਰ / ਸਥਾਨ', mr: 'ठिकाण', bho: 'केंद्र / जगह' },
  'Plant Part / Variety': { hi: 'पौधे का भाग / किस्म', pa: 'ਪੌਦੇ ਦਾ ਹਿੱਸਾ / ਕਿਸਮ', mr: 'वनस्पतीचा भाग / जात', bho: 'पौधा के भाग / किस्म' },
  'Notes / QC / Temp': { hi: 'टिप्पणी / गुणवत्ता / तापमान', pa: 'ਨੋਟਸ / ਗੁਣਵੱਤਾ / ਤਾਪਮਾਨ', mr: 'नोंदी / गुणवत्ता / तापमान', bho: 'नोट्स / गुणवत्ता / तापमान' },
  'Generate Batch ID & Live Herb QR Passport': { hi: 'बैच ID और लाइव जड़ी-बूटी QR बनाएँ', pa: 'ਬੈਚ ID ਤੇ ਲਾਈਵ QR ਬਣਾਓ', mr: 'बॅच ID व लाईव्ह QR तयार करा', bho: 'बैच ID अउर लाइव QR बनाईं' },
  'Verify Provenance': { hi: 'उत्पत्ति सत्यापित करें', pa: 'ਤਸਦੀਕ ਕਰੋ', mr: 'पडताळणी करा', bho: 'उत्पत्ति जाँचीं' },
  'Origin / Harvest Site Label': { hi: 'उत्पत्ति / कटाई स्थल नाम', pa: 'ਵਾਢੀ ਸਥਾਨ ਦਾ ਨਾਮ', mr: 'उगम / काढणी ठिकाण', bho: 'कटाई जगह के नाम' },
  'Verify Chain Integrity': { hi: 'ब्लॉकचेन सुरक्षा जाँचें', pa: 'ਬਲਾਕਚੇਨ ਜਾਂਚੋ', mr: 'ब्लॉकचेन सुरक्षितता तपासा', bho: 'ब्लॉकचेन सुरक्षा जाँचीं' },

  // GeoPulse & Smart Land Mapper & GPS Fields Measure
  'GeoPulse Live Distance Tracking': { hi: 'जियोपल्स लाइव दूरी ट्रैकिंग', pa: 'ਜੀਓਪਲਸ ਲਾਈਵ ਦੂਰੀ ਟਰੈਕਿੰਗ', mr: 'जिओपल्स लाईव्ह अंतर ट्रॅकिंग', bho: 'जियोपल्स लाइव दूरी ट्रैकिंग' },
  'Field / Farm Name': { hi: 'खेत / फ़ार्म का नाम', pa: 'ਖੇਤ ਦਾ ਨਾਮ', mr: 'शेताचे नाव', bho: 'खेत के नाम' },
  'Regional Bigha Standard': { hi: 'क्षेत्रीय बीघा मानक', pa: 'ਖੇਤਰੀ ਬਿੱਘਾ ਮਿਆਰ', mr: 'प्रादेशिक मोजमाप मानक', bho: 'क्षेत्रीय बीघा मानक' },
  'State Unit Standard': { hi: 'राज्य इकाई मानक', pa: 'ਰਾਜ ਇਕਾਈ ਮਿਆਰ', mr: 'राज्य एकक मानक', bho: 'राज्य इकाई मानक' },
  'Village / Area': { hi: 'गाँव / क्षेत्र', pa: 'ਪਿੰਡ / ਇਲਾਕਾ', mr: 'गाव / परिसर', bho: 'गाँव / इलाका' },
  'Plot Name': { hi: 'प्लॉट का नाम', pa: 'ਪਲਾਟ ਦਾ ਨਾਮ', mr: 'प्लॉटचे नाव', bho: 'प्लॉट के नाम' },
  'AreaGPS (Get Position N)': { hi: 'AreaGPS (कोना जोड़ें)', pa: 'AreaGPS (ਕੋਨਾ ਜੋੜੋ)', mr: 'AreaGPS (कोपरा जोडा)', bho: 'AreaGPS (कोना जोड़ीं)' },
  'Place / Field / Mandi Label': { hi: 'जगह / खेत / मंडी का नाम', pa: 'ਥਾਂ / ਖੇਤ / ਮੰਡੀ ਦਾ ਨਾਮ', mr: 'ठिकाण / शेत / बाजार नाव', bho: 'जगह / खेत / मंडी नाम' },
  'Trip / Field label': { hi: 'यात्रा / खेत नाम', pa: 'ਯਾਤਰਾ / ਖੇਤ ਨਾਮ', mr: 'प्रवास / शेत नाव', bho: 'यात्रा / खेत नाम' },

  // Soil Intelligence & AgroLens
  'Health & NPK Lab': { hi: 'मिट्टी स्वास्थ्य और NPK लैब', pa: 'ਮਿੱਟੀ ਸਿਹਤ ਤੇ NPK ਲੈਬ', mr: 'माती आरोग्य व NPK लॅब', bho: 'माटी सेहत अउर NPK लैब' },
  'Soil Type & Camera': { hi: 'मिट्टी का प्रकार और कैमरा जाँच', pa: 'ਮਿੱਟੀ ਦੀ ਕਿਸਮ ਤੇ ਕੈਮਰਾ ਜਾਂਚ', mr: 'मातीचा प्रकार व कॅमेरा तपासणी', bho: 'माटी के किस्म अउर कैमरा जाँच' },
  'AgroLens Satellite AI': { hi: 'एग्रोलेंस सैटेलाइट AI', pa: 'ਐਗਰੋਲੈਂਸ ਸੈਟੇਲਾਈਟ AI', mr: 'ॲग्रोलेन्स सॅटेलाइट AI', bho: 'एग्रोलेंस सैटेलाइट AI' },
  'Moisture Logs': { hi: 'नमी रिकॉर्ड', pa: 'ਨਮੀ ਰਿਕਾਰਡ', mr: 'ओलावा नोंदी', bho: 'नमी रिकॉर्ड' },
  'Save Moisture Reading': { hi: 'नमी रीडिंग सहेजें', pa: 'ਨਮੀ ਰੀਡਿੰਗ ਸੁਰੱਖਿਅਤ ਕਰੋ', mr: 'ओलावा नोंद जतन करा', bho: 'नमी रीडिंग सेव करीं' },
  'Nitrogen N (#13)': { hi: 'नाइट्रोजन (N)', pa: 'ਨਾਈਟ੍ਰੋਜਨ (N)', mr: 'नायट्रोजन (N)', bho: 'नाइट्रोजन (N)' },
  'Phosphorus P (#14)': { hi: 'फ़ॉस्फोरस (P)', pa: 'ਫਾਸਫੋਰਸ (P)', mr: 'फॉस्फरस (P)', bho: 'फास्फोरस (P)' },
  'Potassium K (#15)': { hi: 'पोटैशियम (K)', pa: 'ਪੋਟਾਸ਼ੀਅਮ (K)', mr: 'पोटॅशियम (K)', bho: 'पोटाशियम (K)' },
  'Organic Carbon': { hi: 'ऑर्गेनिक कार्बन', pa: 'ਜੈਵਿਕ ਕਾਰਬਨ', mr: 'सेंद्रिय कार्बन', bho: 'आर्गेनिक कार्बन' },
  'Salinity (EC)': { hi: 'लवणता (EC)', pa: 'ਲੂਣਾਪਨ (EC)', mr: 'क्षारता (EC)', bho: 'खारापन (EC)' },
  'Boron (B)': { hi: 'बोरॉन (B)', pa: 'ਬੋਰਾਨ (B)', mr: 'बोरॉन (B)', bho: 'बोरॉन (B)' },
  'Zinc (Zn)': { hi: 'ज़िंक (Zn)', pa: 'ਜ਼ਿੰਕ (Zn)', mr: 'झिंक (Zn)', bho: 'जिंक (Zn)' },
  'Sulphur (S)': { hi: 'सल्फर (S)', pa: 'ਸਲਫਰ (S)', mr: 'गंधक (S)', bho: 'सल्फर (S)' },
  'Copper Cu (ppm)': { hi: 'कॉपर Cu (ppm)', pa: 'ਕਾਂਬਾ Cu (ppm)', mr: 'तांबे Cu (ppm)', bho: 'कॉपर Cu (ppm)' },
  'Compute': { hi: 'गणना करें', pa: 'ਹਿਸਾਬ ਕਰੋ', mr: 'गणना करा', bho: 'गणना करीं' },
  'Sentinel-2 Spectral Soil Indices & Multi-Model NPK Ensemble': {
    hi: 'सेंटिनल-2 सैटेलाइट मिट्टी सूचकांक व NPK मॉडल',
    pa: 'ਸੈਂਟੀਨਲ-2 ਸੈਟੇਲਾਈਟ ਮਿੱਟੀ ਸੂਚਕਾਂਕ ਤੇ NPK ਮਾਡਲ',
    mr: 'सेंटिनल-2 सॅटेलाइट माती निर्देशांक व NPK मॉडेल',
    bho: 'सेंटिनल-2 सैटेलाइट माटी सूचकांक अउर NPK मॉडल',
  },

  // Weather Intelligence
  '45–46 · 7d & 15d Forecast': { hi: '7 और 15 दिन का मौसम', pa: '7 ਤੇ 15 ਦਿਨ ਦਾ ਮੌਸਮ', mr: '7 व 15 दिवसांचा अंदाज', bho: '7 अउर 15 दिन के मौसम' },
  '47–50 · 48h Rain, Temp, RH & Wind': { hi: '48 घंटे बारिश, तापमान, नमी व हवा', pa: '48 ਘੰਟੇ ਮੀਂਹ, ਤਾਪਮਾਨ ਤੇ ਹਵਾ', mr: '48 तास पाऊस, तापमान व वारा', bho: '48 घंटा बारिश, तापमान अउर हवा' },
  '51–53 · Storm, Frost & Heat Alerts': { hi: 'आंधी, पाला व लू अलर्ट', pa: 'ਤੂਫ਼ਾਨ, ਕੋਹਰਾ ਤੇ ਗਰਮੀ ਅਲਰਟ', mr: 'वादळ, थंडी व उष्णता अलर्ट', bho: 'आँधी, पाला अउर लू अलर्ट' },
  '54–56 · Suggestions, Irrigation & Spray': { hi: 'सिंचाई व छिड़काव की सही सलाह', pa: 'ਸਿੰਚਾਈ ਤੇ ਸਪ੍ਰੇ ਸਲਾਹ', mr: 'सिंचन व फवारणी सल्ला', bho: 'सिंचाई अउर छिड़काव सलाह' },
  'Save Thresholds & Re-Evaluate Alerts': { hi: 'सीमा सहेजें और अलर्ट जाँचें', pa: 'ਸੀਮਾ ਸੁਰੱਖਿਅਤ ਕਰੋ', mr: 'मर्यादा जतन करा', bho: 'सीमा सेव करीं' },
  'Frost ≤ °C': { hi: 'पाला ≤ °C', pa: 'ਕੋਹਰਾ ≤ °C', mr: 'थंडी ≤ °C', bho: 'पाला ≤ °C' },
  'Heat ≥ °C': { hi: 'लू ≥ °C', pa: 'ਗਰਮੀ ≥ °C', mr: 'उष्णता ≥ °C', bho: 'लू ≥ °C' },
  'Rain ≥ mm': { hi: 'बारिश ≥ मिमी', pa: 'ਮੀਂਹ ≥ ਮਿਮੀ', mr: 'पाऊस ≥ मिमी', bho: 'बारिश ≥ मिमी' },

  // Crop Doctor, Wheat Sim, Bori Counter
  'Crop Hint:': { hi: 'फसल चुनें:', pa: 'ਫ਼ਸਲ ਚੁਣੋ:', mr: 'पीक निवडा:', bho: 'फसल चुनीं:' },
  'Healthy Green %': { hi: 'स्वस्थ हरा हिस्सा %', pa: 'ਸਿਹਤਮੰਦ ਹਰਾ %', mr: 'निरोगी हिरवा %', bho: 'स्वस्थ हरियर %' },
  'Yellow Chlorosis %': { hi: 'पीलापन %', pa: 'ਪੀਲਾਪਨ %', mr: 'पिवळेपणा %', bho: 'पियराइल %' },
  'Brown Necrosis %': { hi: 'भूरा सूखा धब्बा %', pa: 'ਭੂਰਾ ਧੱਬਾ %', mr: 'तपकिरी डाग %', bho: 'भूरा दाग %' },
  'White Mildew %': { hi: 'सफेद फफूंद %', pa: 'ਚਿੱਟੀ ਉੱਲੀ %', mr: 'पांढरी बुरशी %', bho: 'उजला फफूंद %' },
  'Freeze Frame & Edit Boxes': { hi: 'फ़ोटो रोकें और बॉक्स बदलें', pa: 'ਫੋਟੋ ਰੋਕੋ ਤੇ ਬਾਕਸ ਬਦਲੋ', mr: 'फोटो थांबवा व बॉक्स बदला', bho: 'फोटो रोकीं अउर बॉक्स बदलीं' },
  'Run OpenCV Scan': { hi: 'OpenCV स्कैन चलाएँ', pa: 'OpenCV ਸਕੈਨ ਚਲਾਓ', mr: 'OpenCV स्कॅन करा', bho: 'OpenCV स्कैन चलाईं' },
  'Select Crop': { hi: 'फसल चुनें', pa: 'ਫ਼ਸਲ ਚੁਣੋ', mr: 'पीक निवडा', bho: 'फसल चुनीं' },
  'Weight / Bori (kg)': { hi: 'वज़न / बोरी (किलो)', pa: 'ਭਾਰ / ਬੋਰੀ (ਕਿਲੋ)', mr: 'वजन / पोते (किलो)', bho: 'वजन / बोरी (किलो)' },
  'Grains / Head': { hi: 'दाने / बाली', pa: 'ਦਾਣੇ / ਸਿੱਟਾ', mr: 'दाणे / ओंबी', bho: 'दाना / बाली' },
  'Photo Ground Area (m²)': { hi: 'फ़ोटो क्षेत्रफल (वर्ग मीटर)', pa: 'ਫੋਟੋ ਖੇਤਰਫਲ (ਵਰਗ ਮੀਟਰ)', mr: 'फोटो क्षेत्रफळ (चौ.मी.)', bho: 'फोटो रकबा (वर्ग मीटर)' },
  'Ground Truth Labels': { hi: 'सही लेबल डेटा', pa: 'ਅਸਲੀ ਲੇਬਲ ਡੇਟਾ', mr: 'मूळ लेबल डेटा', bho: 'असली लेबल डेटा' },
  'Predicted Labels': { hi: 'मॉडल अनुमान लेबल', pa: 'ਅੰਦਾਜ਼ਾ ਲੇਬਲ', mr: 'अंदाजित लेबल', bho: 'अनुमान लेबल' },

  // Export-Import & QR Passport
  'QR Traceability': { hi: 'QR पहचान पासपोर्ट', pa: 'QR ਪਛਾਣ ਪਾਸਪੋਰਟ', mr: 'QR ओळख पासपोर्ट', bho: 'QR पहचान पासपोर्ट' },
  'Export Hub': { hi: 'निर्यात हब', pa: 'ਨਿਰਯਾਤ ਹੱਬ', mr: 'निर्यात केंद्र', bho: 'निर्यात हब' },
  'Farmer Full Name *': { hi: 'किसान का पूरा नाम *', pa: 'ਕਿਸਾਨ ਦਾ ਪੂਰਾ ਨਾਮ *', mr: 'शेतकऱ्याचे पूर्ण नाव *', bho: 'किसान के पूरा नाम *' },
  'Farmer Phone / WhatsApp': { hi: 'किसान फ़ोन / व्हाट्सएप', pa: 'ਕਿਸਾਨ ਫੋਨ / ਵਟਸਐਪ', mr: 'शेतकरी फोन / व्हॉट्सॲप', bho: 'किसान फोन / व्हाट्सएप' },
  'Crop Name *': { hi: 'फसल का नाम *', pa: 'ਫ਼ਸਲ ਦਾ ਨਾਮ *', mr: 'पिकाचे नाव *', bho: 'फसल के नाम *' },
  'Variety / Quality Type': { hi: 'किस्म / गुणवत्ता प्रकार', pa: 'ਕਿਸਮ / ਗੁਣਵੱਤਾ', mr: 'जात / गुणवत्ता', bho: 'किस्म / गुणवत्ता' },
  'Total Field (Bigha)': { hi: 'कुल खेत (बीघा)', pa: 'ਕੁੱਲ ਖੇਤ (ਬਿੱਘਾ)', mr: 'एकूण शेत (बिघा)', bho: 'कुल खेत (बीघा)' },
  'Yield / Bigha (q/Bigha)': { hi: 'उपज / बीघा (क्विंटल)', pa: 'ਝਾੜ / ਬਿੱਘਾ (ਕੁਇੰਟਲ)', mr: 'उत्पादन / बिघा (क्विंटल)', bho: 'उपज / बीघा (क्विंटल)' },
  'Total Quantity (Quintal) *': { hi: 'कुल मात्रा (क्विंटल) *', pa: 'ਕੁੱਲ ਮਾਤਰਾ (ਕੁਇੰਟਲ) *', mr: 'एकूण प्रमाण (क्विंटल) *', bho: 'कुल मात्रा (क्विंटल) *' },
  'Farmer Selling Price (₹ / Quintal) *': { hi: 'किसान बिक्री भाव (₹ / क्विंटल) *', pa: 'ਕਿਸਾਨ ਵਿਕਰੀ ਭਾਅ (₹ / ਕੁਇੰਟਲ) *', mr: 'शेतकरी विक्री दर (₹ / क्विंटल) *', bho: 'किसान बिक्री भाव (₹ / क्विंटल) *' },
  'Origin (Village, District, State) *': { hi: 'स्थान (गाँव, ज़िला, राज्य) *', pa: 'ਸਥਾਨ (ਪਿੰਡ, ਜ਼ਿਲ੍ਹਾ, ਰਾਜ) *', mr: 'उगम (गाव, जिल्हा, राज्य) *', bho: 'जगह (गाँव, जिला, राज्य) *' },
  'Quality Grade *': { hi: 'गुणवत्ता ग्रेड *', pa: 'ਗੁਣਵੱਤਾ ਗ੍ਰੇਡ *', mr: 'गुणवत्ता दर्जा *', bho: 'गुणवत्ता ग्रेड *' },
  'Batch ID (Auto / Custom)': { hi: 'बैच ID (ऑटो / अपना)', pa: 'ਬੈਚ ID', mr: 'बॅच ID', bho: 'बैच ID' },
  'Destination Market / Country': { hi: 'गंतव्य बाज़ार / देश', pa: 'ਮੰਡੀ / ਦੇਸ਼', mr: 'बाजारपेठ / देश', bho: 'बाजार / देश' },
  'FOB Price (USD / Tonne)': { hi: 'FOB भाव (USD / टन)', pa: 'FOB ਭਾਅ (USD / ਟਨ)', mr: 'FOB दर (USD / टन)', bho: 'FOB भाव (USD / टन)' },
  'Freight + Port (₹/Tonne)': { hi: 'भाड़ा + पोर्ट (₹/टन)', pa: 'ਕਿਰਾਇਆ + ਪੋਰਟ (₹/ਟਨ)', mr: 'भाडे + पोर्ट (₹/टन)', bho: 'भाड़ा + पोर्ट (₹/टन)' },
  'Enter Batch ID (e.g. ANX-2026-1234)': { hi: 'बैच ID लिखें', pa: 'ਬੈਚ ID ਲਿਖੋ', mr: 'बॅच ID टाका', bho: 'बैच ID लिखीं' },
  'Enter farmer name': { hi: 'किसान का नाम लिखें', pa: 'ਕਿਸਾਨ ਦਾ ਨਾਮ ਲਿਖੋ', mr: 'शेतकऱ्याचे नाव टाका', bho: 'किसान के नाम लिखीं' },
  '10-digit mobile number': { hi: '10 अंकों का मोबाइल नंबर', pa: '10 ਅੰਕਾਂ ਦਾ ਮੋਬਾਈਲ ਨੰਬਰ', mr: '10 अंकी मोबाईल नंबर', bho: '10 अंक के मोबाइल नंबर' },
  'Village, District, State': { hi: 'गाँव, ज़िला, राज्य', pa: 'ਪਿੰਡ, ਜ਼ਿਲ੍ਹਾ, ਰਾਜ', mr: 'गाव, जिल्हा, राज्य', bho: 'गाँव, जिला, राज्य' },
  'Verify': { hi: 'सत्यापित करें', pa: 'ਤਸਦੀਕ ਕਰੋ', mr: 'तपासा', bho: 'जाँचीं' },

  // Mandi, Crop Planner, Seed/Fertilizer, FPO, Auth
  'AI Recommender': { hi: 'AI फसल सलाहकार', pa: 'AI ਫ਼ਸਲ ਸਲਾਹਕਾਰ', mr: 'AI पीक सल्लागार', bho: 'AI फसल सलाहकार' },
  'Pull SQLite Soil Card': { hi: 'सहेजा मिट्टी कार्ड लाएँ', pa: 'ਮਿੱਟੀ ਕਾਰਡ ਲਿਆਓ', mr: 'जतन माती कार्ड आणा', bho: 'माटी कार्ड ले आईं' },
  'Area (Acres)': { hi: 'क्षेत्रफल (एकड़)', pa: 'ਖੇਤਰਫਲ (ਏਕੜ)', mr: 'क्षेत्र (एकर)', bho: 'रकबा (एकड़)' },
  'Budget (₹)': { hi: 'बजट (₹)', pa: 'ਬਜਟ (₹)', mr: 'बजेट (₹)', bho: 'बजट (₹)' },
  'District (Trained 645)': { hi: 'ज़िला', pa: 'ਜ਼ਿਲ੍ਹਾ', mr: 'जिल्हा', bho: 'जिला' },
  'Season (#26)': { hi: 'मौसम / सीज़न', pa: 'ਸੀਜ਼ਨ', mr: 'हंगाम', bho: 'सीजन' },
  'State (#27)': { hi: 'राज्य', pa: 'ਰਾਜ', mr: 'राज्य', bho: 'राज्य' },
  'Water (#28)': { hi: 'पानी की उपलब्धता', pa: 'ਪਾਣੀ ਦੀ ਉਪਲਬਧਤਾ', mr: 'पाण्याची उपलब्धता', bho: 'पानी के उपलब्धता' },
  'Crop / Fasal': { hi: 'फसल', pa: 'ਫ਼ਸਲ', mr: 'पीक', bho: 'फसल' },
  'District / Mandi': { hi: 'ज़िला / मंडी', pa: 'ਜ਼ਿਲ੍ਹਾ / ਮੰਡੀ', mr: 'जिल्हा / बाजार', bho: 'जिला / मंडी' },
  'Bid ₹/q': { hi: 'बोली ₹/क्विंटल', pa: 'ਬੋਲੀ ₹/ਕੁਇੰਟਲ', mr: 'बोली ₹/क्विंटल', bho: 'बोली ₹/क्विंटल' },
  'Predict Mandi Price': { hi: 'मंडी भाव निकालें', pa: 'ਮੰਡੀ ਭਾਅ ਕੱਢੋ', mr: 'बाजारभाव काढा', bho: 'मंडी भाव निकालीं' },
  'FPO Dashboard': { hi: 'FPO डैशबोर्ड', pa: 'FPO ਡੈਸ਼ਬੋਰਡ', mr: 'FPO डॅशबोर्ड', bho: 'FPO डैशबोर्ड' },
  'Bulk Pools': { hi: 'सामूहिक खरीद पूल', pa: 'ਸਮੂਹ ਖਰੀਦ ਪੂਲ', mr: 'गट खरेदी पूल', bho: 'समूह खरीद पूल' },
  'Farmer Chat': { hi: 'किसान चर्चा', pa: 'ਕਿਸਾਨ ਗੱਲਬਾਤ', mr: 'शेतकरी चर्चा', bho: 'किसान बातचीत' },
  'Video & Training': { hi: 'वीडियो व प्रशिक्षण', pa: 'ਵੀਡੀਓ ਤੇ ਸਿਖਲਾਈ', mr: 'व्हिडिओ व प्रशिक्षण', bho: 'वीडियो अउर प्रशिक्षण' },
  'Sign In': { hi: 'लॉगिन करें', pa: 'ਲੌਗਇਨ ਕਰੋ', mr: 'लॉगिन करा', bho: 'लॉगिन करीं' },
  'Create Account': { hi: 'नया खाता बनाएँ', pa: 'ਨਵਾਂ ਖਾਤਾ ਬਣਾਓ', mr: 'नवीन खाते तयार करा', bho: 'नया खाता बनाईं' },
  'Email OTP': { hi: 'ईमेल OTP', pa: 'ਈਮੇਲ OTP', mr: 'ईमेल OTP', bho: 'ईमेल OTP' },
  'Email Address *': { hi: 'ईमेल पता *', pa: 'ਈਮੇਲ ਪਤਾ *', mr: 'ईमेल पत्ता *', bho: 'ईमेल पता *' },
  'Full Name *': { hi: 'पूरा नाम *', pa: 'ਪੂਰਾ ਨਾਮ *', mr: 'पूर्ण नाव *', bho: 'पूरा नाम *' },
  'Full Name': { hi: 'पूरा नाम', pa: 'ਪੂਰਾ ਨਾਮ', mr: 'पूर्ण नाव', bho: 'पूरा नाम' },
  'Password': { hi: 'पासवर्ड', pa: 'ਪਾਸਵਰਡ', mr: 'पासवर्ड', bho: 'पासवर्ड' },
  'Account Role': { hi: 'खाता भूमिका', pa: 'ਖਾਤਾ ਭੂਮਿਕਾ', mr: 'खाते भूमिका', bho: 'खाता भूमिका' },
  'Village': { hi: 'गाँव', pa: 'ਪਿੰਡ', mr: 'गाव', bho: 'गाँव' },
  'District': { hi: 'ज़िला', pa: 'ਜ਼ਿਲ੍ਹਾ', mr: 'जिल्हा', bho: 'जिला' },
  'State': { hi: 'राज्य', pa: 'ਰਾਜ', mr: 'राज्य', bho: 'राज्य' },
  'Verify Batch QR': { hi: 'बैच QR जाँचें', pa: 'ਬੈਚ QR ਜਾਂਚੋ', mr: 'बॅच QR तपासा', bho: 'बैच QR जाँचीं' },
  'Delivery village / farm gate': { hi: 'डिलीवरी गाँव / खेत का पता', pa: 'ਡਿਲੀਵਰੀ ਪਿੰਡ / ਖੇਤ ਦਾ ਪਤਾ', mr: 'डिलिव्हरी गाव / शेताचा पत्ता', bho: 'डिलीवरी गाँव / खेत पता' },
  'Write items, quantity, and preferred delivery date...': { hi: 'सामान, मात्रा और डिलीवरी तारीख लिखें...', pa: 'ਸਾਮਾਨ, ਮਾਤਰਾ ਤੇ ਮਿਤੀ ਲਿਖੋ...', mr: 'साहित्य, प्रमाण व तारीख लिहा...', bho: 'सामान, मात्रा अउर तारीख लिखीं...' },
  'Share a crop update, question, or bulk buying plan...': { hi: 'फसल अपडेट, सवाल या सामूहिक खरीद योजना लिखें...', pa: 'ਫ਼ਸਲ ਅਪਡੇਟ ਜਾਂ ਸਵਾਲ ਲਿਖੋ...', mr: 'पीक माहिती किंवा प्रश्न लिहा...', bho: 'फसल अपडेट या सवाल लिखीं...' },

  // Common Buttons, Labels, Crops & Statuses
  'Save': { hi: 'सहेजें', pa: 'ਸੁਰੱਖਿਅਤ ਕਰੋ', mr: 'जतन करा', bho: 'सेव करीं' },
  'Delete': { hi: 'हटाएँ', pa: 'ਹਟਾਓ', mr: 'काढा', bho: 'हटाईं' },
  'Edit': { hi: 'बदलें', pa: 'ਬਦਲੋ', mr: 'बदला', bho: 'बदलीं' },
  'Cancel': { hi: 'रद्द करें', pa: 'ਰੱਦ ਕਰੋ', mr: 'रद्द करा', bho: 'रद्द करीं' },
  'Close': { hi: 'बंद करें', pa: 'ਬੰਦ ਕਰੋ', mr: 'बंद करा', bho: 'बंद करीं' },
  'Refresh': { hi: 'ताज़ा करें', pa: 'ਤਾਜ਼ਾ ਕਰੋ', mr: 'रिफ्रेश करा', bho: 'ताजा करीं' },
  'Start': { hi: 'शुरू करें', pa: 'ਸ਼ੁਰੂ ਕਰੋ', mr: 'सुरू करा', bho: 'शुरू करीं' },
  'Stop': { hi: 'बंद करें', pa: 'ਬੰਦ ਕਰੋ', mr: 'थांबवा', bho: 'रोकीं' },
  'Pause': { hi: 'रोकें', pa: 'ਰੋਕੋ', mr: 'थांबवा', bho: 'रोकीं' },
  'Play': { hi: 'चलाएँ', pa: 'ਚਲਾਓ', mr: 'चालवा', bho: 'चलाईं' },
  'Reset': { hi: 'रीसेट', pa: 'ਰੀਸੈੱਟ', mr: 'रीसेट', bho: 'रीसेट' },
  'Download': { hi: 'डाउनलोड', pa: 'ਡਾਊਨਲੋਡ', mr: 'डाउनलोड', bho: 'डाउनलोड' },
  'Print': { hi: 'प्रिंट', pa: 'ਪ੍ਰਿੰਟ', mr: 'प्रिंट', bho: 'प्रिंट' },
  'Upload': { hi: 'अपलोड', pa: 'ਅਪਲੋਡ', mr: 'अपलोड', bho: 'अपलोड' },
  'Search': { hi: 'खोजें', pa: 'ਖੋਜੋ', mr: 'शोधा', bho: 'खोजीं' },
  'Date': { hi: 'तारीख़', pa: 'ਮਿਤੀ', mr: 'तारीख', bho: 'तारीख' },
  'Time': { hi: 'समय', pa: 'ਸਮਾਂ', mr: 'वेळ', bho: 'समय' },
  'Quantity': { hi: 'मात्रा', pa: 'ਮਾਤਰਾ', mr: 'प्रमाण', bho: 'मात्रा' },
  'Commodity': { hi: 'फसल / जिंस', pa: 'ਫ਼ਸਲ / ਜਿਣਸ', mr: 'पीक / धान्य', bho: 'फसल / अनाज' },
  'Crop': { hi: 'फसल', pa: 'ਫ਼ਸਲ', mr: 'पीक', bho: 'फसल' },
  'Acres': { hi: 'एकड़', pa: 'ਏਕੜ', mr: 'एकर', bho: 'एकड़' },
  'Season': { hi: 'सीज़न', pa: 'ਸੀਜ਼ਨ', mr: 'हंगाम', bho: 'सीजन' },
  'Soil': { hi: 'मिट्टी', pa: 'ਮਿੱਟੀ', mr: 'माती', bho: 'माटी' },
  'Category': { hi: 'श्रेणी', pa: 'ਸ਼੍ਰੇਣੀ', mr: 'वर्ग', bho: 'श्रेणी' },
  'Amount ₹': { hi: 'राशि ₹', pa: 'ਰਕਮ ₹', mr: 'रक्कम ₹', bho: 'रकम ₹' },
  'Cost ₹': { hi: 'खर्च ₹', pa: 'ਖਰਚ ₹', mr: 'खर्च ₹', bho: 'खर्चा ₹' },
  'Revenue ₹': { hi: 'कमाई ₹', pa: 'ਆਮਦਨ ₹', mr: 'उत्पन्न ₹', bho: 'कमाई ₹' },
  'Year': { hi: 'साल', pa: 'ਸਾਲ', mr: 'वर्ष', bho: 'साल' },
  'Now': { hi: 'अभी', pa: 'ਹੁਣ', mr: 'आता', bho: 'अभी' },
  'Loading…': { hi: 'लोड हो रहा है…', pa: 'ਲੋਡ ਹੋ ਰਿਹਾ ਹੈ…', mr: 'लोड होत आहे…', bho: 'लोड होत बा…' },
  'Disease': { hi: 'रोग AI', pa: 'ਰੋਗ AI', mr: 'रोग AI', bho: 'रोग AI' },
  'Bori': { hi: 'बोरी', pa: 'ਬੋਰੀ', mr: 'पोती', bho: 'बोरी' },
  'Mandi': { hi: 'मंडी', pa: 'ਮੰਡੀ', mr: 'बाजार', bho: 'मंडी' },
  'Wheat': { hi: 'गेहूँ', pa: 'ਕਣਕ', mr: 'गहू', bho: 'गेंहूँ' },
  'Mustard': { hi: 'सरसों', pa: 'ਸਰ੍ਹੋਂ', mr: 'मोहरी', bho: 'सरसों' },
  'Potato': { hi: 'आलू', pa: 'ਆਲੂ', mr: 'बटाटा', bho: 'आलू' },
  'Maize': { hi: 'मक्का', pa: 'ਮੱਕੀ', mr: 'मका', bho: 'मक्का' },
  'Rice (Paddy)': { hi: 'धान', pa: 'ਝੋਨਾ', mr: 'भात / धान', bho: 'धान' },
  'Tomato': { hi: 'टमाटर', pa: 'ਟਮਾਟਰ', mr: 'टोमॅटो', bho: 'टमाटर' },
  'Sugarcane': { hi: 'गन्ना', pa: 'ਗੰਨਾ', mr: 'ऊस', bho: 'ऊख / गन्ना' },
  'Soybean': { hi: 'सोयाबीन', pa: 'ਸੋਇਆਬੀਨ', mr: 'सोयाबीन', bho: 'सोयाबीन' },
  'Healthy': { hi: 'स्वस्थ', pa: 'ਸਿਹਤਮੰਦ', mr: 'निरोगी', bho: 'स्वस्थ' },
  'Diseased': { hi: 'रोगग्रस्त', pa: 'ਬੀਮਾਰ', mr: 'रोगग्रस्त', bho: 'रोग लागल' },
  'High': { hi: 'उच्च', pa: 'ਉੱਚ', mr: 'उच्च', bho: 'ज्यादा' },
  'Medium': { hi: 'मध्यम', pa: 'ਦਰਮਿਆਨਾ', mr: 'मध्यम', bho: 'मध्यम' },
  'Low': { hi: 'कम', pa: 'ਘੱਟ', mr: 'कमी', bho: 'कम' },
  'Check Against IMSCS Standards': { hi: 'IMSCS मानकों से जाँचें', pa: 'IMSCS ਮਿਆਰਾਂ ਨਾਲ ਜਾਂਚੋ', mr: 'IMSCS मानकांशी तपासा', bho: 'IMSCS मानक से जाँचीं' },
};

// Reverse lookup so switching between HI/PA/MR/BHO/EN restores cleanly
const REVERSE_EN_MAP = new Map<string, string>();
for (const [en, forms] of Object.entries(PHRASE_MAP)) {
  REVERSE_EN_MAP.set(en, en);
  REVERSE_EN_MAP.set(forms.hi, en);
  REVERSE_EN_MAP.set(forms.pa, en);
  REVERSE_EN_MAP.set(forms.mr, en);
  REVERSE_EN_MAP.set(forms.bho, en);
}

const SORTED_EN_KEYS = Object.keys(PHRASE_MAP).sort((a, b) => b.length - a.length);

export function translatePhrase(en: string, hiFallback: string | undefined, lang: Language): string {
  if (lang === 'en') return en;
  if (NATIVE_LANGS.has(lang)) {
    const nl = lang as NativeLang;
    const hit = PHRASE_MAP[en];
    if (hit && hit[nl]) return hit[nl];
    if (lang === 'hi' && hiFallback) return hiFallback;
    return en; // Leave clean English so Google Translate handles unmapped phrases cleanly
  }
  // For GU / BN / TA / TE / KN / ML / OR / UR, keep English source for Google Translate widget
  return en;
}

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE', 'TEXTAREA', 'INPUT', 'OPTION']);
const TRANSLATED_ATTRS = ['placeholder', 'title', 'aria-label', 'alt'] as const;
const ORIGINAL_TEXT = new WeakMap<Text, string>();
const ORIGINAL_ATTRS = new WeakMap<Element, Partial<Record<(typeof TRANSLATED_ATTRS)[number], string>>>();

function isInsideSkipZone(el: Element | null): boolean {
  if (!el) return true;
  if (
    el.closest(
      '.notranslate, [translate="no"], .skiptranslate, .goog-te-banner-frame, #google_translate_element, .goog-te-combo'
    )
  ) {
    return true;
  }
  return false;
}

function translateSingleString(trimmed: string, lang: NativeLang): string | null {
  const exactKey = REVERSE_EN_MAP.get(trimmed);
  if (exactKey && PHRASE_MAP[exactKey]?.[lang]) {
    return PHRASE_MAP[exactKey][lang];
  }
  let updated = trimmed;
  let changed = false;
  for (const k of SORTED_EN_KEYS) {
    if (k.length < 6) continue;
    if (updated.includes(k)) {
      updated = updated.split(k).join(PHRASE_MAP[k][lang]);
      changed = true;
    }
  }
  return changed ? updated : null;
}

/** Always translates input placeholders, titles, aria-labels & alt attributes (Google Translate often skips these). */
export function applyAttributeTranslation(root: HTMLElement | null, lang: Language): void {
  if (!root) return;
  const elements = root.querySelectorAll<Element>('[placeholder], [title], [aria-label], [alt]');
  elements.forEach((el) => {
    if (isInsideSkipZone(el)) return;
    let saved = ORIGINAL_ATTRS.get(el);
    if (!saved) {
      saved = {};
      for (const attr of TRANSLATED_ATTRS) {
        const cur = el.getAttribute(attr);
        if (cur) saved[attr] = cur;
      }
      ORIGINAL_ATTRS.set(el, saved);
    }

    for (const attr of TRANSLATED_ATTRS) {
      const orig = saved[attr];
      if (!orig) continue;
      if (lang === 'en' || !NATIVE_LANGS.has(lang)) {
        if (el.getAttribute(attr) !== orig) el.setAttribute(attr, orig);
      } else {
        const replaced = translateSingleString(orig.trim(), lang as NativeLang);
        const next = replaced ? orig.replace(orig.trim(), replaced) : orig;
        if (el.getAttribute(attr) !== next) el.setAttribute(attr, next);
      }
    }
  });
}

/** Safe WeakMap-backed offline dictionary translator for visible DOM text nodes + attributes. */
export function applyDomTranslation(root: HTMLElement | null, lang: Language): void {
  if (!root) return;

  // Always run attribute translation (placeholders, tooltips, aria-labels)
  applyAttributeTranslation(root, lang);

  // If Google Translate is actively managing the DOM, skip text mutation
  const gtActive =
    document.documentElement.classList.contains('translated-ltr') ||
    document.documentElement.classList.contains('translated-rtl');
  if (gtActive && lang !== 'en') return;

  const isGoogleOnly = lang !== 'en' && !NATIVE_LANGS.has(lang);

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => {
      const parent = node.parentElement;
      if (!parent || SKIP_TAGS.has(parent.tagName) || isInsideSkipZone(parent)) {
        return NodeFilter.FILTER_REJECT;
      }
      const val = node.nodeValue;
      if (!val || !val.trim()) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  let cur = walker.nextNode() as Text | null;
  while (cur) {
    if (!ORIGINAL_TEXT.has(cur)) {
      ORIGINAL_TEXT.set(cur, cur.nodeValue || '');
    }
    const orig = ORIGINAL_TEXT.get(cur) || '';
    const trimmed = orig.trim();

    if (lang === 'en' || isGoogleOnly) {
      // Restore clean English source so Google Translate (or English mode) never sees mixed scripts
      const revEn = REVERSE_EN_MAP.get(trimmed);
      const next = revEn ? orig.replace(trimmed, revEn) : orig;
      if (cur.nodeValue !== next) cur.nodeValue = next;
    } else {
      const replaced = translateSingleString(trimmed, lang as NativeLang);
      if (replaced) {
        const next = orig.replace(trimmed, replaced);
        if (cur.nodeValue !== next) cur.nodeValue = next;
      }
    }
    cur = walker.nextNode() as Text | null;
  }
}
