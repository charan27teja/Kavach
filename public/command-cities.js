// The big cities of India: the 53 million-plus cities of the national accident reports, and a few that a disaster made known.
// `pehara` is only the shield a city opens with. It follows the disaster that killed most people there, as far as it is
// documented. Without one it is fire, which kills far more people in India every year than floods or earthquakes.
// Every city can wear every Pehara at any time. Sources: docs/pehara-cities.md
const fires = "Fires killed 6,891 people in India in 2023, floods 266.";
const kerala = "The 2018 floods killed over 480 people in Kerala.";
const table = `
hyderabad|Hyderabad|Telangana|17.3765|78.487|jal|The 2020 floods killed over 70 people in Telangana.
delhi|New Delhi|Delhi|28.6485|77.2095|agni|59 people died in the Uphaar cinema fire, 43 in the Anaj Mandi fire.
mumbai|Mumbai|Maharashtra|19.054|72.865|jal|The 2005 floods killed about 1,094 people in Maharashtra.
bengaluru|Bengaluru|Karnataka|12.9716|77.5946|agni|132 people died in fires here in 2015, among the most of any big city.
chennai|Chennai|Tamil Nadu|13.0604|80.2496|jal|The 2015 floods killed over 500 people in the region.
kolkata|Kolkata|West Bengal|22.5626|88.363|agni|The 2011 hospital fire killed about 90 people.
ahmedabad|Ahmedabad|Gujarat|23.0258|72.5873|bhu|The 2001 earthquake killed 752 people in the city.
pune|Pune|Maharashtra|18.5196|73.8554|jal|The 2019 flash flood killed about 21 people.
surat|Surat|Gujarat|21.1959|72.8302|jal|The 2006 flood killed an estimated 120 to 150 people.
jaipur|Jaipur|Rajasthan|26.9124|75.7873|agni|A gas tanker fire killed at least 14 people in 2024.
kanpur|Kanpur|Uttar Pradesh|26.4609|80.3318|agni|147 people died in fires here in 2015, the most of any big city.
lucknow|Lucknow|Uttar Pradesh|26.85|80.94|agni|
nagpur|Nagpur|Maharashtra|21.1458|79.0882|agni|
ghaziabad|Ghaziabad|Uttar Pradesh|28.6692|77.4378|agni|
indore|Indore|Madhya Pradesh|22.7196|75.8577|agni|
coimbatore|Coimbatore|Tamil Nadu|11.005|76.962|agni|
kochi|Kochi|Kerala|9.9816|76.2999|jal|${kerala}
patna|Patna|Bihar|25.605|85.145|jal|Most of the city stood under water for days in 2019.
kozhikode|Kozhikode|Kerala|11.2588|75.7804|jal|The 2019 floods killed 121 people in Kerala.
bhopal|Bhopal|Madhya Pradesh|23.2599|77.4126|agni|
thrissur|Thrissur|Kerala|10.5276|76.2144|jal|${kerala}
vadodara|Vadodara|Gujarat|22.3072|73.19|jal|A reported 35 people died in the 2024 flood.
agra|Agra|Uttar Pradesh|27.185|78.015|agni|The 2002 shoe factory fire killed at least 42 people.
visakhapatnam|Visakhapatnam|Andhra Pradesh|17.7231|83.3013|agni|
malappuram|Malappuram|Kerala|11.051|76.0711|jal|The 2019 floods killed 121 people in Kerala.
thiruvananthapuram|Thiruvananthapuram|Kerala|8.495|76.95|jal|${kerala}
kannur|Kannur|Kerala|11.8745|75.3704|jal|${kerala}
ludhiana|Ludhiana|Punjab|30.901|75.8573|agni|
nashik|Nashik|Maharashtra|20.0005|73.785|agni|
vijayawada|Vijayawada|Andhra Pradesh|16.511|80.632|jal|The 2024 floods killed at least 35 people in the district.
madurai|Madurai|Tamil Nadu|9.9252|78.1198|agni|
varanasi|Varanasi|Uttar Pradesh|25.3176|83|agni|
meerut|Meerut|Uttar Pradesh|28.9845|77.7064|agni|The 2006 trade fair fire killed 65 people.
faridabad|Faridabad|Haryana|28.4089|77.3178|agni|
rajkot|Rajkot|Gujarat|22.3|70.8|agni|The 2024 game zone fire killed at least 27 people.
jamshedpur|Jamshedpur|Jharkhand|22.795|86.195|agni|
srinagar|Srinagar|Jammu and Kashmir|34.08|74.805|jal|The 2014 floods killed about 277 people in the region.
jabalpur|Jabalpur|Madhya Pradesh|23.17|79.94|bhu|The 1997 earthquake killed at least 38 people.
asansol|Asansol|West Bengal|23.685|86.975|agni|
vasai|Vasai-Virar|Maharashtra|19.4|72.83|agni|
prayagraj|Prayagraj|Uttar Pradesh|25.44|81.845|agni|134 people died in fires here in 2015, among the most of any big city.
dhanbad|Dhanbad|Jharkhand|23.7957|86.4304|agni|
sambhajinagar|Chhatrapati Sambhajinagar|Maharashtra|19.88|75.33|agni|
amritsar|Amritsar|Punjab|31.63|74.872|agni|
jodhpur|Jodhpur|Rajasthan|26.285|73.02|agni|
ranchi|Ranchi|Jharkhand|23.355|85.325|agni|
raipur|Raipur|Chhattisgarh|21.245|81.635|agni|
kollam|Kollam|Kerala|8.89|76.6|agni|The 2016 temple fireworks fire killed over 110 people.
gwalior|Gwalior|Madhya Pradesh|26.215|78.185|agni|
bhilai|Durg-Bhilai|Chhattisgarh|21.2|81.34|agni|
chandigarh|Chandigarh|Chandigarh|30.7333|76.7794|agni|
tiruchirappalli|Tiruchirappalli|Tamil Nadu|10.815|78.695|agni|The 2004 wedding hall fire killed 64 people.
kota|Kota|Rajasthan|25.175|75.85|agni|
guwahati|Guwahati|Assam|26.165|91.755|jal|Floods and landslides killed five people in one day in 2025.
bhubaneswar|Bhubaneswar|Odisha|20.28|85.835|agni|
dehradun|Dehradun|Uttarakhand|30.32|78.035|jal|Flash floods killed at least 15 people in 2025.
imphal|Imphal|Manipur|24.807|93.938|bhu|The 2016 earthquake killed 8 people in India.
shillong|Shillong|Meghalaya|25.575|91.885|bhu|The 1897 earthquake killed about 1,500 people.
bhuj|Bhuj|Gujarat|23.2495|69.668|bhu|The 2001 earthquake killed at least 13,800 people.`;

// Names people still type.
const also = { delhi: "Dilli", mumbai: "Bombay", bengaluru: "Bangalore", chennai: "Madras", kolkata: "Calcutta", pune: "Poona", kochi: "Cochin Ernakulam", kozhikode: "Calicut", thrissur: "Trichur", vadodara: "Baroda", visakhapatnam: "Vizag Waltair", thiruvananthapuram: "Trivandrum", kannur: "Cannanore", kollam: "Quilon", vijayawada: "Bezawada", varanasi: "Banaras Benares Kashi", prayagraj: "Allahabad", sambhajinagar: "Aurangabad", tiruchirappalli: "Trichy", guwahati: "Gauhati", ghaziabad: "NCR", faridabad: "NCR", coimbatore: "Kovai", shillong: "Meghalaya", hyderabad: "Secunderabad", nashik: "Nasik", kanpur: "Cawnpore", jamshedpur: "Tatanagar" };

export const cities = table.trim().split("\n").map((line) => {
  const [id, name, state, lat, lng, pehara, why] = line.split("|");
  return { id, name, also: also[id] ?? "", state, pehara, why: why || fires, own: !!why, center: { lat: +lat, lng: +lng } };
});
const byId = new Map(cities.map((c) => [c.id, c]));
export const cityOf = (id) => byId.get(id);
