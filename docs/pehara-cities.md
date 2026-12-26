# Which Pehara a city opens with

Every city can wear JalPehara (floods), AgniPehara (fires) or BhuPehara (earthquakes) at any time. This list only decides which one is on first. The browser remembers the last choice for each city.

**Rule:** the deadliest flood, fire or earthquake we found documented for the city or its region. Without one, the city opens with AgniPehara, because fires killed 6,891 people in India in 2023 and floods 266 ([NCRB, Accidental Deaths and Suicides in India 2023](https://www.ncrb.gov.in/uploads/files/1ADSIPublication-2023.pdf)).

**What this does not show**
- It is not a ranking. NCRB's printed report gives fire and flood deaths by state, not by city. We could not open its extra city tables.
- Many tolls count a state or a whole region, not only the city. The page says so ("in Kerala", "in the region").
- Tolls differ between sources. The page uses the lower figure or a word such as "at least" or "about".
- A city without its own line has no documented event in our list. That does not mean nothing happened there.
- Heat, landslides, stampedes and chemical accidents are left out. There is no Pehara for them yet.

| City | Opens with | Event | Source |
|---|---|---|---|
| Hyderabad | Jal | 2020 floods, over 70 deaths in Telangana | Wikipedia: 2020 Hyderabad floods |
| New Delhi | Agni | Uphaar cinema 59, Anaj Mandi 43 | Wikipedia: Uphaar Cinema fire, 2019 Delhi factory fire |
| Mumbai | Jal | 2005 floods, about 1,094 in Maharashtra | Wikipedia: Maharashtra floods of 2005 |
| Kanpur, Prayagraj, Bengaluru | Agni | Fire deaths in 2015: 147, 134 and 132 | [Business Standard](https://www.business-standard.com/article/news-ians/413-457-accidental-deaths-in-india-in-2015-117011200333_1.html), [Down To Earth](https://www.downtoearth.org.in/amp/story/urbanisation/20-indian-cities-saw-80-of-building-fire-deaths-63261) |
| Chennai | Jal | 2015 floods, over 500 in the region | Wikipedia: 2015 South India floods |
| Kolkata | Agni | 2011 hospital fire, about 90 | Wikipedia: 2011 AMRI Hospital fire |
| Ahmedabad | Bhu | 2001 earthquake, 752 in the city | Wikipedia: 2001 Gujarat earthquake |
| Bhuj | Bhu | 2001 earthquake, 13,800 to 20,000 | [Deccan Herald](https://www.deccanherald.com/amp/story/opinion%2Fkutch-2001-when-the-ground-would-not-stop-shaking-3877957) |
| Pune | Jal | 2019 flash flood, 21 to 22 | Wikipedia: 2019 Pune flood |
| Surat | Jal | 2006 flood, 120 to 150 (estimate) | Wikipedia: 2006 Surat flood |
| Kochi, Thrissur, Thiruvananthapuram, Kannur | Jal | 2018 floods, over 480 in Kerala | Wikipedia: 2018 Kerala floods |
| Kozhikode, Malappuram | Jal | 2019 floods, 121 in Kerala | Wikipedia: 2019 Kerala floods |
| Patna | Jal | 2019, most of the city under water | Wikipedia: 2019 Bihar floods |
| Vadodara | Jal | 2024 flood, 35 reported | [Gujarat Samachar](https://english.gujaratsamachar.com/news/gujarat/dead-bodies-vadodara-flood-death-toll-35-gujarat-rains) |
| Vijayawada | Jal | 2024 floods, at least 35 in the district | Wikipedia: 2024 Vijayawada floods |
| Srinagar | Jal | 2014 floods, about 277 in the region | Wikipedia: 2014 India–Pakistan floods |
| Guwahati | Jal | 2025, five deaths in one day, landslides included | [Business Standard](https://www.business-standard.com/india-news/five-dead-in-assam-landslides-as-heavy-rain-triggers-floods-in-districts-125053100692_1.html) |
| Dehradun | Jal | 2025 flash floods, at least 15 | [Outlook](https://www.outlookindia.com/national/dehradun-cloudburst-triggers-flooding-rescue-efforts-cm-dhami-calls-it-a-continuing-disaster) |
| Jaipur | Agni | 2024 gas tanker fire, at least 14 | [Scroll](https://scroll.in/latest/1077076/rajasthan-toll-in-lpg-tanker-collision-on-jaipur-highway-increases-to-14) |
| Agra | Agni | 2002 shoe factory fire, at least 42 | [Dawn](https://www.dawn.com/news/37057/42-killed-in-shoe-factory-fire-in-agra) |
| Meerut | Agni | 2006 trade fair fire, 65 | Wikipedia: 2006 Meerut fire |
| Rajkot | Agni | 2024 game zone fire, 27 to 32 | Wikipedia: 2024 Rajkot gaming zone fire |
| Kollam | Agni | 2016 temple fireworks, over 110 | Wikipedia: Puttingal temple fire |
| Tiruchirappalli | Agni | 2004 wedding hall fire, 64 | Wikipedia: Srirangam marriage hall fire |
| Jabalpur | Bhu | 1997 earthquake, 38 to 56 | Wikipedia: 1997 Jabalpur earthquake |
| Imphal | Bhu | 2016 earthquake, 8 in India | Wikipedia: 2016 Imphal earthquake |
| Shillong | Bhu | 1897 earthquake, about 1,500 | Wikipedia: 1897 Assam earthquake |

## The practice scenes

`public/practice.js` makes the same scene for the same city and Pehara every time. Names and positions of streets, fire stations, parks, halls and hospitals are real (OpenStreetMap, collected by `scripts/pehara-places.mjs`). Every report, crew, earthquake, road closure and number of free places is made up. Hyderabad (Jal), New Delhi (Agni) and Bhuj (Bhu) have scenes written by hand.
