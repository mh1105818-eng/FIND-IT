// ~150 named places: IoBM campus spots + Karachi landmarks, malls, bus stops, cafes.
// Coordinates are [longitude, latitude] and APPROXIMATE — Phase 2 task: replace them with
// pins copied from Google Maps before the final report.

// IoBM, Korangi Creek (approximate campus centre)
const IOBM = [67.1131, 24.8155];

// Campus polygon used by the $geoWithin demo (roughly 600 m x 500 m around the centre).
const CAMPUS_POLYGON = {
  type: 'Polygon',
  coordinates: [[
    [IOBM[0] - 0.003, IOBM[1] - 0.0023],
    [IOBM[0] + 0.003, IOBM[1] - 0.0023],
    [IOBM[0] + 0.003, IOBM[1] + 0.0023],
    [IOBM[0] - 0.003, IOBM[1] + 0.0023],
    [IOBM[0] - 0.003, IOBM[1] - 0.0023]
  ]]
};

const campusSpots = [
  'Main Gate', 'Library', 'Cafeteria', 'Auditorium', 'Admin Block', 'Business School Block', 'CS Block',
  'Engineering Block', 'Media Lab', 'Computer Lab 1', 'Computer Lab 2', 'Computer Lab 3', 'Sports Complex',
  'Cricket Ground', 'Basketball Court', 'Gym', 'Prayer Area', 'Parking A', 'Parking B', 'Parking C',
  'Student Lounge', 'Faculty Lounge', 'Exam Hall', 'Lecture Hall 1', 'Lecture Hall 2', 'Lecture Hall 3',
  'Lecture Hall 4', 'Seminar Room', 'Career Services Office', 'Bookshop', 'Photocopy Shop', 'Bank Booth',
  'Medical Room', 'Hostel Gate', 'Point Bus Stop', 'Food Court', 'Garden', 'Amphitheatre', 'Registrar Office',
  'Finance Office', 'Lost & Found Desk', 'Security Office', 'Rooftop Terrace', 'Student Affairs', 'Common Room'
];

// Deterministic spread of campus spots inside the polygon.
const campus = campusSpots.map((name, i) => {
  const angle = (i * 137.5 * Math.PI) / 180; // golden-angle spiral
  const r = 0.0004 + 0.0021 * Math.sqrt((i + 1) / campusSpots.length);
  return {
    name: `IoBM ${name}`,
    type: 'campus',
    area: 'Korangi Creek',
    coordinates: { type: 'Point', coordinates: [+(IOBM[0] + r * Math.cos(angle)).toFixed(6), +(IOBM[1] + 0.8 * r * Math.sin(angle)).toFixed(6)] }
  };
});

// [name, type, area, lng, lat]
const city = [
  ['Dolmen Mall Clifton', 'mall', 'Clifton', 67.0297, 24.8021],
  ['Ocean Mall', 'mall', 'Clifton', 67.0322, 24.8200],
  ['Lucky One Mall', 'mall', 'Gulshan', 67.0874, 24.9324],
  ['Dolmen Mall Tariq Road', 'mall', 'PECHS', 67.0597, 24.8716],
  ['Atrium Mall', 'mall', 'Saddar', 67.0309, 24.8572],
  ['Millennium Mall', 'mall', 'Gulistan-e-Jauhar', 67.1130, 24.9040],
  ['Park Towers', 'mall', 'Clifton', 67.0310, 24.8160],
  ['Forum Mall', 'mall', 'Clifton', 67.0345, 24.8205],
  ['Emerald Tower', 'mall', 'Clifton', 67.0330, 24.8240],
  ['Zainab Market', 'market', 'Saddar', 67.0290, 24.8565],
  ['Empress Market', 'market', 'Saddar', 67.0300, 24.8620],
  ['Bohri Bazaar', 'market', 'Saddar', 67.0255, 24.8580],
  ['Tariq Road Market', 'market', 'PECHS', 67.0605, 24.8730],
  ['Zamzama Boulevard', 'market', 'DHA', 67.0350, 24.8125],
  ['Khadda Market', 'market', 'DHA', 67.0560, 24.8040],
  ['Bahadurabad Chowrangi', 'market', 'Bahadurabad', 67.0700, 24.8825],
  ['Hyderi Market', 'market', 'North Nazimabad', 67.0400, 24.9360],
  ['Sea View Beach', 'park', 'Clifton', 67.0384, 24.7935],
  ['Bagh Ibn-e-Qasim', 'park', 'Clifton', 67.0270, 24.8115],
  ['Hill Park', 'park', 'PECHS', 67.0745, 24.8705],
  ['Safari Park', 'park', 'Gulshan', 67.0985, 24.9220],
  ['Aladin Park', 'park', 'Gulshan', 67.0960, 24.9070],
  ['Beach View Park', 'park', 'Clifton', 67.0295, 24.8080],
  ['Mazar-e-Quaid', 'landmark', 'Jamshed Town', 67.0410, 24.8753],
  ['Frere Hall', 'landmark', 'Civil Lines', 67.0330, 24.8475],
  ['Port Grand', 'landmark', 'Keamari', 66.9853, 24.8445],
  ['Teen Talwar', 'landmark', 'Clifton', 67.0335, 24.8320],
  ['Do Darya', 'restaurant', 'DHA', 67.0650, 24.7860],
  ['Boat Basin', 'restaurant', 'Clifton', 67.0320, 24.8240],
  ['Burns Road Food Street', 'restaurant', 'Saddar', 67.0185, 24.8575],
  ['Kolachi Restaurant', 'restaurant', 'DHA', 67.0670, 24.7880],
  ['Xander\'s Cafe', 'cafe', 'DHA', 67.0640, 24.8030],
  ['Espresso Khayaban-e-Ittehad', 'cafe', 'DHA', 67.0590, 24.8010],
  ['Coffee Wagera', 'cafe', 'DHA', 67.0480, 24.8120],
  ['Gloria Jean\'s Zamzama', 'cafe', 'DHA', 67.0352, 24.8118],
  ['Butlers Chocolate Cafe', 'cafe', 'Clifton', 67.0300, 24.8150],
  ['Ginsoy Bukhari', 'restaurant', 'DHA', 67.0610, 24.7990],
  ['Cafe Flo', 'cafe', 'DHA', 67.0450, 24.8100],
  ['Tim Hortons Shahrah-e-Faisal', 'cafe', 'Shahrah-e-Faisal', 67.0870, 24.8790],
  ['Cafe Korangi Road', 'cafe', 'Korangi', 67.1210, 24.8310],
  ['Chai Wala Korangi Creek', 'cafe', 'Korangi Creek', 67.1150, 24.8190],
  ['Jinnah International Airport', 'transport', 'Airport', 67.1608, 24.9065],
  ['Cantt Station', 'transport', 'Saddar', 67.0480, 24.8460],
  ['City Station', 'transport', 'Saddar', 66.9990, 24.8515],
  ['Sohrab Goth Bus Terminal', 'transport', 'Sohrab Goth', 67.0820, 24.9510],
  ['Karachi University', 'university', 'Gulshan', 67.1210, 24.9415],
  ['NED University', 'university', 'Gulshan', 67.1110, 24.9330],
  ['IBA City Campus', 'university', 'Saddar', 67.0190, 24.8650],
  ['IBA Main Campus', 'university', 'Gulshan', 67.1150, 24.9395],
  ['SZABIST Clifton', 'university', 'Clifton', 67.0280, 24.8195],
  ['FAST Karachi', 'university', 'Shah Latif', 67.2640, 24.8570],
  ['Habib University', 'university', 'Gulistan-e-Jauhar', 67.1380, 24.9055],
  ['Aga Khan University', 'university', 'Stadium Road', 67.0745, 24.8920]
];

const cityPlaces = city.map(([name, type, area, lng, lat]) => ({ name, type, area, coordinates: { type: 'Point', coordinates: [lng, lat] } }));

// Bus stops / chowrangis along common routes to IoBM and across the city.
const busStops = [
  ['Korangi Crossing', 67.1240, 24.8370], ['Qayyumabad Chowrangi', 67.0920, 24.8330], ['Akhtar Colony', 67.0810, 24.8380],
  ['Kala Pul', 67.0670, 24.8400], ['FTC Bus Stop', 67.0650, 24.8620], ['Nursery Stop', 67.0640, 24.8665],
  ['Lal Kothi', 67.0770, 24.8740], ['Karsaz', 67.0900, 24.8800], ['Drigh Road', 67.1180, 24.8870],
  ['Natha Khan Bridge', 67.1500, 24.8930], ['Malir Halt', 67.1890, 24.8990], ['Shah Faisal Colony', 67.1570, 24.8800],
  ['Nipa Chowrangi', 67.0970, 24.9180], ['Maskan Chowrangi', 67.0900, 24.9300], ['Johar Mor', 67.1300, 24.9160],
  ['Gulshan Chowrangi', 67.0920, 24.9235], ['Hasan Square', 67.0800, 24.9030], ['Civic Centre', 67.0760, 24.8990],
  ['Sohrab Goth Stop', 67.0830, 24.9490], ['Water Pump', 67.0580, 24.9250], ['Ayesha Manzil', 67.0670, 24.9300],
  ['Nagan Chowrangi', 67.0640, 24.9640], ['Power House Chowrangi', 67.0500, 24.9730], ['Five Star Chowrangi', 67.0450, 24.9420],
  ['Numaish Chowrangi', 67.0350, 24.8720], ['Tower', 66.9990, 24.8510], ['Regal Chowk', 67.0280, 24.8590],
  ['Metropole', 67.0290, 24.8500], ['PIDC', 67.0310, 24.8430], ['Clifton Bridge', 67.0330, 24.8360],
  ['Khayaban-e-Ittehad Stop', 67.0590, 24.8000], ['Shaheed-e-Millat Stop', 67.0770, 24.8710], ['Baloch Colony Bridge', 67.0830, 24.8610],
  ['Jam Sadiq Bridge', 67.1020, 24.8350], ['Ibrahim Hyderi Stop', 67.1460, 24.8190], ['Korangi Industrial Area', 67.1100, 24.8290],
  ['Singer Chowrangi', 67.1380, 24.8350], ['Vita Chowrangi', 67.1060, 24.8440], ['Korangi No. 5', 67.1290, 24.8320],
  ['DHA Phase 7 Stop', 67.0780, 24.8240], ['DHA Phase 8 Stop', 67.0820, 24.7960], ['Gizri Stop', 67.0490, 24.8250],
  ['Kemari Stop', 66.9800, 24.8350], ['Lyari Expressway Stop', 67.0050, 24.8800], ['Gulbahar Stop', 67.0220, 24.8930],
  ['Liaquatabad No. 10', 67.0450, 24.9050], ['Teen Hatti', 67.0400, 24.8920], ['Gurumandir', 67.0420, 24.8810],
  ['Sharifabad', 67.0610, 24.9150], ['Rashid Minhas Road Stop', 67.1010, 24.9010], ['Safoora Chowrangi', 67.1460, 24.9330],
  ['Moti Mahal', 67.0790, 24.9300]
];

const stops = busStops.map(([name, lng, lat]) => ({ name, type: 'bus_stop', area: 'Karachi', coordinates: { type: 'Point', coordinates: [lng, lat] } }));

const LOCATIONS = [...campus, ...cityPlaces, ...stops];

module.exports = { LOCATIONS, IOBM, CAMPUS_POLYGON };
