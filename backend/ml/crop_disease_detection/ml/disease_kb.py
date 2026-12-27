"""
Verified Agricultural Disease Knowledgebase (ICAR / State Agricultural University aligned).

SAFETY RULE: Never invent pesticide brand names, chemical dosages, or application intervals.
Always recommend local KVK / licensed agronomist verification before chemical intervention.
"""

from __future__ import annotations

from typing import Dict, List, Optional


DISEASE_DATABASE: Dict[str, Dict[str, object]] = {
    "bacterial leaf blight": {
        "display_name": "Bacterial Leaf Blight",
        "crop": "Rice (Paddy)",
        "hindi_name": "धान का जीवाणु झुलसा (BLB)",
        "status": "Diseased",
        "pathogen": "Xanthomonas oryzae pv. oryzae (Bacterium)",
        "symptoms": [
            "Water-soaked yellowish-white stripes beginning at leaf tips or margins.",
            "Lesions elongate with wavy margins and gradually dry to a pale straw color.",
            "Bacterial ooze droplets may appear on young lesions in humid early mornings.",
        ],
        "causes": [
            "Warm humid weather with driving rain and storms causing leaf wounds.",
            "Standing floodwater moving bacteria across neighboring paddy plots.",
            "Excessive Nitrogen fertilization producing lush, susceptible tissue.",
        ],
        "prevention": [
            "Plant locally recommended BLB-tolerant paddy varieties.",
            "Avoid clipping seedling leaf tips during transplanting.",
            "Maintain clean bunds and avoid continuous deep standing water.",
            "Apply Nitrogen in balanced split doses with adequate Potassium.",
        ],
        "treatment": [
            "Drain excess standing water from affected plots temporarily.",
            "Suspend additional top-dressing of Urea until spread stabilizes.",
            "Consult the nearest Krishi Vigyan Kendra (KVK) or State Agricultural Officer for approved bactericide/bio-agent recommendations and label instructions.",
        ],
        "practices": [
            "Scout windward field borders first after heavy monsoon rainfall.",
            "Do not move tools or enter wet diseased plots before visiting healthy fields.",
            "Keep field sanitation after harvest to lower inoculum carryover.",
        ],
        "source": "ICAR / IRRI Rice Knowledge Bank",
    },
    "brown spot": {
        "display_name": "Brown Spot",
        "crop": "Rice (Paddy)",
        "hindi_name": "धान का भूरा धब्बा रोग",
        "status": "Diseased",
        "pathogen": "Bipolaris oryzae (Fungus)",
        "symptoms": [
            "Small oval to circular dark brown lesions scattered evenly across leaf blades.",
            "Older lesions often develop greyish-white centers with distinct brown borders and yellow halos.",
            "Severe infection can also spot leaf sheaths and grain glumes.",
        ],
        "causes": [
            "Fungal infection favored by prolonged leaf wetness and high humidity.",
            "Strongly associated with nutrient-deficient soils (low Potassium, Silicon, or balanced NPK).",
            "Infected seed lots carrying fungal spores into new nurseries.",
        ],
        "prevention": [
            "Use certified, disease-free seed and follow recommended seed treatment practices.",
            "Correct soil nutrient deficiencies based on a Soil Health Card report.",
            "Maintain proper plant spacing and balanced drainage.",
        ],
        "treatment": [
            "Improve balanced nutrition (especially Potash/organic matter) as guided by soil test.",
            "Remove severely blighted residues after harvest.",
            "Confirm disease stage with your local KVK / agronomist before choosing any CIBRC-approved fungicide.",
        ],
        "practices": [
            "Monitor poorly drained or sandy low-fertility patches carefully.",
            "Store harvested grain properly dried to reduce seed-borne carryover.",
        ],
        "source": "ICAR / IRRI Rice Knowledge Bank",
    },
    "leaf smut": {
        "display_name": "Leaf Smut",
        "crop": "Rice (Paddy)",
        "hindi_name": "धान का पत्ती कंडुआ (लीफ स्मट)",
        "status": "Diseased",
        "pathogen": "Entyloma oryzae (Fungus)",
        "symptoms": [
            "Small, slightly raised, shiny dark-brown to black rectangular or angular spots.",
            "Spots appear on both upper and lower surfaces of older lower paddy leaves.",
            "Severe infections cause premature yellowing and drying of leaf tips.",
        ],
        "causes": [
            "Airborne and debris-borne fungal spores surviving between kharif crops.",
            "Usually mild late-season disease favored by dense canopy and high Nitrogen.",
        ],
        "prevention": [
            "Practice crop rotation and field sanitation to remove infected crop debris.",
            "Avoid excessive late-season Nitrogen fertilization.",
            "Ensure adequate row spacing for canopy airflow.",
        ],
        "treatment": [
            "Leaf smut is typically minor and rarely causes economic yield loss on its own.",
            "Usually no chemical spray is needed; seek local KVK verification only if infection spreads aggressively to upper flag leaves.",
        ],
        "practices": [
            "Track whether older lower leaves only are affected vs active flag-leaf loss.",
            "Balanced NPK nutrition minimizes late-season susceptibility.",
        ],
        "source": "ICAR / IRRI Rice Knowledge Bank",
    },
    "early blight": {
        "display_name": "Early Blight",
        "crop": "Tomato / Potato",
        "hindi_name": "अगेती झुलसा रोग",
        "status": "Diseased",
        "pathogen": "Alternaria solani (Fungus)",
        "symptoms": [
            "Dark brown circular spots with concentric target-like rings on older lower leaves.",
            "Yellowing halo surrounding expanding lesions.",
            "Gradual drying and premature defoliation from bottom leaves upward.",
        ],
        "causes": [
            "Warm humid conditions with frequent dew or overhead irrigation.",
            "Fungal spores overwintering on crop debris and solanaceous weeds.",
        ],
        "prevention": [
            "Follow 2–3 year crop rotation outside tomato/potato family.",
            "Use mulching and staking to keep lower foliage off soil.",
            "Avoid overhead evening irrigation to limit leaf wetness.",
        ],
        "treatment": [
            "Prune and destroy severely infected lower leaves safely.",
            "Follow locally verified agricultural extension / KVK disease-management guidance and registered product labels.",
        ],
        "practices": [
            "Improve airflow between rows and sanitize pruning tools.",
        ],
        "source": "ICAR-IIHR / State Agricultural University Advisories",
    },
    "late blight": {
        "display_name": "Late Blight",
        "crop": "Potato / Tomato",
        "hindi_name": "पछेती झुलसा रोग",
        "status": "Diseased",
        "pathogen": "Phytophthora infestans (Oomycete)",
        "symptoms": [
            "Water-soaked pale green to dark brown lesions expanding rapidly on leaf margins.",
            "Delicate white cottony growth on leaf undersides during cool foggy mornings.",
        ],
        "causes": [
            "Cool, cloudy, high-humidity weather favoring rapid spore multiplication.",
            "Infected seed tubers or nearby volunteer crop piles.",
        ],
        "prevention": [
            "Use certified blight-free seed tubers and tolerant varieties.",
            "Monitor local fog/high-humidity alerts closely.",
        ],
        "treatment": [
            "Immediately remove heavily blighted plant parts to slow field spread.",
            "Consult local KVK / agriculture officer promptly for approved late-blight management advisories.",
        ],
        "practices": [
            "Destroy cull piles and maintain proper ridge-and-furrow drainage.",
        ],
        "source": "ICAR-CPRI / State Agricultural University Advisories",
    },
    "healthy": {
        "display_name": "Healthy Leaf",
        "crop": "General Crop",
        "hindi_name": "स्वस्थ पत्ती",
        "status": "Healthy",
        "pathogen": "None detected",
        "symptoms": [
            "Uniform green coloration without necrotic spots, water-soaked margins, or powdery coating.",
        ],
        "causes": ["Normal healthy leaf physiology."],
        "prevention": [
            "Continue balanced NPK nutrition, proper irrigation timing, and routine field scouting.",
        ],
        "treatment": ["No disease treatment required."],
        "practices": [
            "Re-check leaves periodically during prolonged rain, fog, or pest-alert periods.",
        ],
        "source": "General Agronomic Guidance",
    },
}


def list_diseases() -> List[Dict[str, object]]:
    """Return all structured disease records in the verified knowledgebase."""
    return [
        {"key": k, **v}
        for k, v in sorted(DISEASE_DATABASE.items(), key=lambda kv: str(kv[1]["display_name"]))
    ]


def lookup_disease(name: str) -> Optional[Dict[str, object]]:
    """Case-insensitive substring lookup for a disease entry."""
    q = name.strip().lower().replace("_", " ").replace("-", " ")
    if not q:
        return None
    if q in DISEASE_DATABASE:
        return {"key": q, **DISEASE_DATABASE[q]}
    for k, v in DISEASE_DATABASE.items():
        if q in k or k in q or q in str(v["display_name"]).lower():
            return {"key": k, **v}
    return None
