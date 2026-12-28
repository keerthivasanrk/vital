"""Localized (en, hi, ta) x tone (gentle, direct, quiet) notification copy catalog."""

from typing import Final

# Tuple order per tone: (title, body)
# Every string is written with SDT autonomy, calm dignity, and zero guilt/shame/FOMO.
NOTIFICATION_COPY: Final[dict[str, dict[str, dict[str, tuple[str, str]]]]] = {
    "hydration": {
        "en": {
            "gentle": ("A calm sip check-in", "A glass of water helps steady your focus whenever you are ready."),
            "direct": ("Hydration check-in", "Sip 250 mL of water when convenient to stay on pace."),
            "quiet": ("Hydration", "250 mL water check-in."),
        },
        "hi": {
            "gentle": ("पानी की सौम्य याद", "जब सुविधा हो, थोड़ा पानी पीना आपकी ऊर्जा को संतुलित रखेगा।"),
            "direct": ("हाइड्रेशन जाँच", "सुविधानुसार 250 mL पानी पिएँ।"),
            "quiet": ("हाइड्रेशन", "250 mL पानी।"),
        },
        "ta": {
            "gentle": ("அமைதியான நீர்ச்சத்து நினைவூட்டல்", "வசதியாக இருக்கும்போது ஒரு கிளாஸ் தண்ணீர் அருந்துங்கள்."),
            "direct": ("நீர்ச்சத்து சரிபார்ப்பு", "நேரம் கிடைக்கும்போது 250 mL தண்ணீர் பருகுங்கள்."),
            "quiet": ("நீர்ச்சத்து", "250 mL தண்ணீர்."),
        },
    },
    "meals": {
        "en": {
            "gentle": ("Nourishment check-in", "Whenever you eat next, a quick meal log keeps FUEL grounded for you."),
            "direct": ("Meal log window", "Record your next meal in FUEL when you are ready."),
            "quiet": ("FUEL", "Meal check-in ready."),
        },
        "hi": {
            "gentle": ("पोषण की याद", "जब अगला भोजन लें, FUEL में सरल प्रविष्टि दर्ज करें।"),
            "direct": ("भोजन लॉग", "सुविधानुसार अपना अगला भोजन FUEL में सहेजें।"),
            "quiet": ("FUEL", "भोजन जाँच।"),
        },
        "ta": {
            "gentle": ("உணவு நினைவூட்டல்", "அடுத்த உணவின்போது FUEL-இல் எளிதாகப் பதிவு செய்யலாம்."),
            "direct": ("உணவு பதிவு", "தயாராகும்போது உங்கள் உணவை FUEL-இல் சேர்க்கவும்."),
            "quiet": ("FUEL", "உணவு பதிவு."),
        },
    },
    "workouts": {
        "en": {
            "gentle": ("Movement invitation", "Today's session is ready—or adapt to an Express or Recovery day anytime."),
            "direct": ("Today's training slot", "Your scheduled workout is ready in TRAIN."),
            "quiet": ("TRAIN", "Session ready."),
        },
        "hi": {
            "gentle": ("गतिविधि आमंत्रण", "आज का सत्र तैयार है—आप कभी भी हल्का या विश्राम विकल्प चुन सकते हैं।"),
            "direct": ("प्रशिक्षण समय", "आपका निर्धारित वर्कआउट TRAIN में तैयार है।"),
            "quiet": ("TRAIN", "सत्र तैयार।"),
        },
        "ta": {
            "gentle": ("இயக்க அழைப்பு", "இன்றைய பயிற்சி தயார்—தேவைப்பட்டால் இலகுவான அமர்வாக மாற்றலாம்."),
            "direct": ("இன்றைய பயிற்சி", "உங்கள் திட்டமிட்ட பயிற்சி TRAIN-இல் உள்ளது."),
            "quiet": ("TRAIN", "பயிற்சி தயார்."),
        },
    },
    "recovery": {
        "en": {
            "gentle": ("Rest counts at 100%", "Take a calm breathwork break or Planned Recovery Day—no pressure."),
            "direct": ("Recovery check-in", "Log sleep, readiness, or a guided mobility reset in REST."),
            "quiet": ("REST", "Recovery check-in."),
        },
        "hi": {
            "gentle": ("विश्राम भी प्रगति है", "शांत श्वास या योजनाबद्ध रिकवरी दिवस 100% गिना जाता है।"),
            "direct": ("रिकवरी जाँच", "REST में नींद, तत्परता या मोबिलिटी सत्र दर्ज करें।"),
            "quiet": ("REST", "रिकवरी जाँच।"),
        },
        "ta": {
            "gentle": ("ஓய்வும் 100% முன்னேற்றம்", "அமைதியான சுவாசம் அல்லது திட்டமிட்ட ஓய்வு நாளைத் தேர்வு செய்யலாம்."),
            "direct": ("மீட்பு சரிபார்ப்பு", "REST-இல் தூக்கம் அல்லது மீட்பு அமர்வைப் பதிவு செய்யவும்."),
            "quiet": ("REST", "மீட்பு நேரம்."),
        },
    },
    "weigh_in": {
        "en": {
            "gentle": ("Optional weekly check-in", "Log measurements only if helpful—progress stays private to you."),
            "direct": ("Weekly measurement log", "Optional body measurement check-in is open in You."),
            "quiet": ("Measurements", "Optional check-in."),
        },
        "hi": {
            "gentle": ("वैकल्पिक साप्ताहिक जाँच", "यदि उपयोगी लगे तभी माप दर्ज करें—आपके आँकड़े निजी रहते हैं।"),
            "direct": ("साप्ताहिक माप", "वैकल्पिक माप लॉग आपके प्रोफ़ाइल में उपलब्ध है।"),
            "quiet": ("माप", "वैकल्पिक जाँच।"),
        },
        "ta": {
            "gentle": ("விருப்ப வாராந்திர பதிவு", "உதவியாக இருந்தால் மட்டுமே அளவீடுகளைப் பதிவு செய்யவும்; இது தனிப்பட்டது."),
            "direct": ("வாராந்திர அளவீடு", "விருப்ப உடல் அளவீடு பதிவு செய்யத் தயாராக உள்ளது."),
            "quiet": ("அளவீடு", "விருப்பப் பதிவு."),
        },
    },
    "check_ins": {
        "en": {
            "gentle": ("Evening reflection", "A calm 30-second check-in with VITA helps tailor tomorrow cleanly."),
            "direct": ("Daily check-in", "Share how your energy feels today in VITA."),
            "quiet": ("Check-in", "Quick energy note."),
        },
        "hi": {
            "gentle": ("शाम का शांत चेक-इन", "VITA के साथ 30 सेकंड की समीक्षा कल की योजना को सहज बनाती है।"),
            "direct": ("दैनिक चेक-इन", "VITA में आज की ऊर्जा स्थिति साझा करें।"),
            "quiet": ("चेक-इन", "संक्षिप्त समीक्षा।"),
        },
        "ta": {
            "gentle": ("அமைதியான தினசரி சரிபார்ப்பு", "VITA உடன் 30 வினாடி சரிபார்ப்பு நாளைய திட்டத்தை எளிதாக்கும்."),
            "direct": ("தினசரி சரிபார்ப்பு", "இன்றைய ஆற்றல் நிலையை VITA-இல் பகிரவும்."),
            "quiet": ("சரிபார்ப்பு", "குறுகிய பதிவு."),
        },
    },
    "battles": {
        "en": {
            "gentle": ("Friendly Battle update", "Check in on your opt-in category-fair Battle standings."),
            "direct": ("Battle update", "View your active 7-day Battle progress in Pulse."),
            "quiet": ("Battles", "Standings updated."),
        },
        "hi": {
            "gentle": ("मित्रवत बैटल अपडेट", "अपने ऑप्ट-इन बैटल की प्रगति शांति से देखें।"),
            "direct": ("बैटल अपडेट", "Pulse में अपने 7-दिवसीय बैटल की स्थिति देखें।"),
            "quiet": ("बैटल", "नया अपडेट।"),
        },
        "ta": {
            "gentle": ("நட்பு போட்டி தகவல்", "உங்கள் சமநிலை 7-நாள் போட்டியின் நிலையைப் பார்க்கலாம்."),
            "direct": ("போட்டி புதுப்பிப்பு", "Pulse-இல் உங்கள் போட்டி முன்னேற்றத்தைப் பார்க்கவும்."),
            "quiet": ("போட்டி", "புதுப்பிப்பு."),
        },
    },
    "social": {
        "en": {
            "gentle": ("Warm Pulse note", "Your Crew or Chasers shared an encouraging update in Pulse."),
            "direct": ("Pulse activity", "New Crew or Chaser activity is waiting in Pulse."),
            "quiet": ("Pulse", "New community note."),
        },
        "hi": {
            "gentle": ("पल्स से शुभकामना", "आपके क्रू या चेज़र ने Pulse में उत्साहवर्धक अपडेट साझा किया है।"),
            "direct": ("पल्स गतिविधि", "Pulse में नई सामुदायिक गतिविधि उपलब्ध है।"),
            "quiet": ("Pulse", "नया संदेश।"),
        },
        "ta": {
            "gentle": ("பல்ஸ் அன்புக் குறிப்பு", "உங்கள் குழு அல்லது நண்பர் Pulse-இல் உற்சாகமான பதிவைப் பகிர்ந்துள்ளார்."),
            "direct": ("Pulse செயல்பாடு", "Pulse-இல் புதிய சமூகப் புதுப்பிப்பு உள்ளது."),
            "quiet": ("Pulse", "புதிய குறிப்பு."),
        },
    },
    "coach_messages": {
        "en": {
            "gentle": ("New coach note", "Your VITA companion or Verified Coach left a thoughtful suggestion."),
            "direct": ("Coach message", "A new coaching reply is ready to review."),
            "quiet": ("VITA", "New note ready."),
        },
        "hi": {
            "gentle": ("कोच से संदेश", "आपके VITA या सत्यापित कोच ने एक उपयोगी सुझाव साझा किया है।"),
            "direct": ("कोच संदेश", "समीक्षा के लिए नया कोच उत्तर तैयार है।"),
            "quiet": ("VITA", "नया संदेश।"),
        },
        "ta": {
            "gentle": ("பயிற்சியாளர் குறிப்பு", "உங்கள் VITA அல்லது சரிபார்க்கப்பட்ட பயிற்சியாளர் ஒரு பரிந்துரையைப் பகிர்ந்துள்ளார்."),
            "direct": ("பயிற்சியாளர் செய்தி", "பார்வையிட புதிய பயிற்சி பதில் தயாராக உள்ளது."),
            "quiet": ("VITA", "புதிய குறிப்பு."),
        },
    },
    "system": {
        "en": {
            "gentle": ("Calm rhythm update", "Your verified activity has been recorded cleanly in VITAL."),
            "direct": ("Account update", "A new VITAL system update is available."),
            "quiet": ("VITAL", "Account update."),
        },
        "hi": {
            "gentle": ("लय अपडेट", "आपकी सत्यापित गतिविधि VITAL में सुरक्षित रूप से दर्ज हो गई है।"),
            "direct": ("सिस्टम अपडेट", "VITAL में नया खाता अपडेट उपलब्ध है।"),
            "quiet": ("VITAL", "नया अपडेट।"),
        },
        "ta": {
            "gentle": ("அமைதியான புதுப்பிப்பு", "உங்கள் சரிபார்க்கப்பட்ட செயல்பாடு VITAL-இல் பாதுகாப்பாகப் பதிவாகியுள்ளது."),
            "direct": ("கணக்கு புதுப்பிப்பு", "VITAL-இல் புதிய கணக்கு புதுப்பிப்பு உள்ளது."),
            "quiet": ("VITAL", "கணக்கு புதுப்பிப்பு."),
        },
    },
    "daily_drop": {
        "en": {
            "gentle": ("Your Daily Drop is ready", "You showed up today—collect a calm +20 XP Daily Drop when you like."),
            "direct": ("Daily Drop available", "Today's bounded +20 XP Daily Drop is ready to claim."),
            "quiet": ("Daily Drop", "+20 XP ready."),
        },
        "hi": {
            "gentle": ("आज का डेली ड्रॉप तैयार है", "आज के स्वस्थ कदम के लिए सुविधानुसार +20 XP डेली ड्रॉप प्राप्त करें।"),
            "direct": ("डेली ड्रॉप उपलब्ध", "आज का +20 XP डेली ड्रॉप क्लेम करने के लिए तैयार है।"),
            "quiet": ("डेली ड्रॉप", "+20 XP तैयार।"),
        },
        "ta": {
            "gentle": ("இன்றைய டெய்லி டிராப் தயார்", "இன்றைய ஆரோக்கியப் பதிவிற்கு +20 XP டெய்லி டிராப்பைப் பெற்றுக்கொள்ளலாம்."),
            "direct": ("டெய்லி டிராப் தயார்", "இன்றைய +20 XP டெய்லி டிராப் பெறத் தயாராக உள்ளது."),
            "quiet": ("டெய்லி டிராப்", "+20 XP தயார்."),
        },
    },
}
