// Real Page addresses (from the platform, Nov 2026) and where they really are: does locate() put each one in the
// right district, and close enough to the right spot? Each case: [address, district, [lat, lng, km] | null].
// km is how far from that spot still counts as right (a neighbourhood ~1.5 km, a road or postcode area more).
import test from 'node:test';
import assert from 'node:assert/strict';
import { DISTRICTS, locate } from '../src/geo/locate.js';

const km = (a, b) => {
  const dy = (a[0] - b[0]) * 111;
  const dx = (a[1] - b[1]) * 111 * Math.cos((a[0] * Math.PI) / 180);
  return Math.hypot(dx, dy);
};

// places used below (lat, lng)
const P = {
  paltan: [23.733, 90.412], fulbaria: [23.7247, 90.4059], chawkbazar: [23.7175, 90.396], shahjadpur: [23.793, 90.426],
  bhatara: [23.7997, 90.4313], hatirpool: [23.7411, 90.391], karwanBazar: [23.7518, 90.3912], bijoynagar: [23.7355, 90.4115],
  dhanmondi: [23.7479, 90.3746], dakshinkhan: [23.866, 90.42], pallabi: [23.825, 90.358], bashundharaRA: [23.8193, 90.4526],
  nikunja2: [23.8323, 90.4172], mohammadpur: [23.7637, 90.3632], basabo: [23.7395, 90.428], shyamoli: [23.7745, 90.3655],
  siddheshwari: [23.7445, 90.4103], dmch: [23.7255, 90.3976], greenRoad: [23.75, 90.386], sreemangal: [24.3065, 91.7296],
  tejgaon: [23.76, 90.395], gopibagh: [23.723, 90.4235], rajarbagh: [23.7385, 90.421], shantinagar: [23.7395, 90.4145],
  du: [23.733, 90.3955], katabon: [23.7385, 90.3905], baitulMukarram: [23.7295, 90.4125], kniAve1205: [23.745, 90.39],
  courthouse: [23.7085, 90.4085], nazimuddin: [23.7155, 90.3985], nawabpur: [23.7165, 90.4145], banglabazar: [23.7087, 90.4118],
  newMarket: [23.7334, 90.384], gulshan1: [23.7806, 90.4169], gulshan2: [23.7947, 90.4137], kamrangirchar: [23.716, 90.372],
  elephantRoad: [23.74, 90.3855], lakshmibazar: [23.711, 90.417], kachukhet: [23.793, 90.388], cantonment: [23.82, 90.4],
  motijheel: [23.733, 90.418], khilgaon: [23.749, 90.426], rayerBazar: [23.7445, 90.36], kathalbagan: [23.7495, 90.389],
  banani: [23.794, 90.4035], houseBuilding: [23.8735, 90.4003], agargaon: [23.778, 90.378], gendaria: [23.705, 90.425],
  mirpur: [23.8124, 90.3641], mirpurDOHS: [23.8364, 90.3697], kurmitola: [23.825, 90.405], panthapath: [23.7515, 90.387],
  bashundharaCity: [23.751, 90.3905], banasree: [23.763, 90.438], tongi: [23.89, 90.403], rampura: [23.762, 90.421],
  uttara: [23.87, 90.395], jigatola: [23.739, 90.375], bangshal: [23.716, 90.406], jatrabari: [23.71, 90.434],
  middleBadda: [23.78, 90.422], purbachal: [23.85, 90.5],
  m1: [23.8019, 90.3524], m2: [23.805, 90.3585], m6: [23.8105, 90.3636], m10: [23.8104, 90.3715], m11: [23.8179, 90.3721], m12: [23.8254, 90.3697],
  s3: [23.8642, 90.3962], s4: [23.8642, 90.4028], s6: [23.8729, 90.403], s7: [23.87, 90.3973], s9: [23.8774, 90.3982], s10: [23.8823, 90.3894],
  s11: [23.8774, 90.3905], s12: [23.8717, 90.3816], s14: [23.8672, 90.3895],
};
const at = (k, r = 1.5) => [...P[k], r];

const CASES = [
  // a Dhaka neighbourhood with the name of a town elsewhere, a road or hotel named after a town
  ['Bhatara, Jagannathpur, Dhaka, Bangladesh., Dhaka, Bangladesh', 'Dhaka', at('bhatara', 2)],
  ['K-51/1/A, Jagannathpur, Shahid Abdul Aziz Sharak, Vatara, Dhaka, Bangladesh', 'Dhaka', at('bhatara', 2.5)],
  ['55/C, Noakhali Tower, ( lift 13) Purana paltab, Dhaka, Dhaka, Bangladesh', 'Dhaka', at('paltan')],
  ['Golden plaza (2nd floor),Secretariat road, Fulbaria,Dhaka-1000. (West Pass of Bongo-bazar Market), Dhaka, Bangladesh', 'Dhaka', at('fulbaria')],
  ['Fulbaria Super Market , Dhaka, Bangladesh', 'Dhaka', at('fulbaria')],
  ['69/70 Moulvi Bazar,Tower,Chowk Bazar, Dhaka,Bangladesh , Dhaka, Bangladesh', 'Dhaka', at('chawkbazar', 2)],
  ['Ga-9,Shahjadpur,Progati Shoroni,Dhaka 1212, Dhaka, Bangladesh', 'Dhaka', at('shahjadpur', 2)],
  ['Shop - G-3,G-6,G-14,G-21,G-114,Suvastu Nazar Velley,Shahjadpur,Dhaka-1212, Dhaka, Bangladesh', 'Dhaka', at('shahjadpur', 2)],
  ['Shop no 2/58 eastern plaza 1st floor, sonargaon road, Dhaka, Bangladesh', 'Dhaka', at('hatirpool')],
  ['185, Sonargaon Road, Rose View Tower, Lift -5, Near Hatirpool Kacha Bazar, Katabon, Dhaka, Dhaka, Bangladesh', 'Dhaka', at('hatirpool')],
  ['Shop 2/17, Eastern Plaza Shopping Complex, Sonargaon Road, Hatirpool, Dhaka 1205, Dhaka, Bangladesh', 'Dhaka', at('hatirpool')],
  ['Pan Pacific Sonargaon Hotel, L-105 (Ground Floor) 107, Kazi Nazrul Islam Avenue, Dhaka, Bangladesh', 'Dhaka', at('karwanBazar', 2.5)],
  ['Troi, Plot#34, 8th Floor, Sonargaon Janpath, Sector#11, Uttara', 'Dhaka', at('s11')],
  ['Solus Corporation, 185, Navana Rahim Ardent, 39 Kakrail, Bijoynagar, Dhaka-1000, Dhaka, Bangladesh', 'Dhaka', at('bijoynagar')],
  ['17 No. Ice Factory Road, LalMia Tower, 10 Tala Plot A-01 Sadarghat, Chittagong, Chittagong, Bangladesh', 'Chittagong', null],
  ['New market,Amtol ,Chittagong Rifel club, Chittagong, Bangladesh', 'Chittagong', null],
  ['Shop No: 13-14, Stylo Premises Market, New Market, Rajshahi, Bangladesh', 'Rajshahi', null],
  ['Shop No # 38, Somir Uddin New Market Bogura , Bogura, Bangladesh', 'Bogra', null],
  ['Uposohor Sector 2, Rajshahi, Bangladesh', 'Rajshahi', null],
  // the district people write first, Facebook's city ("Dhaka") last: the district wins
  ['sirajganj , Dhaka, Bangladesh', 'Sirajganj', null],
  ['Pangsha;Rajbari;Dhaka', 'Rajbari', null],
  ['pangsha razbari , Dhaka, Bangladesh', 'Rajbari', null],
  ['বড়াইগ্রাম, নাটোর, Dhaka, Bangladesh', 'Natore', null],
  ['Mymensingh, Dhaka, Bangladesh', 'Mymensingh', null],
  ['Boro Dhulundi Mohadebpur Ghior Manikganj, Dhaka, Bangladesh', 'Manikganj', null],
  ['Tangail , Dhaka, Bangladesh', 'Tangail', null],
  ['Kumarkhali,kushtia, Dhaka, Bangladesh', 'Kushtia', null],
  ['From Bheramara, Dhaka, Bangladesh', 'Kushtia', null],
  ['Sonargaon, Dhaka Division, Bangladesh', 'Narayanganj', null],
  // typed "Dhaka" = the division; Facebook's city one of its districts: that district
  ['dhaka , Rajoir, Bangladesh', 'Madaripur', null],
  ['Dhaka, Tangail, Bangladesh', 'Tangail', null],
  ['Dhaka, Narayanganj, Bangladesh', 'Narayanganj', null],
  ['Dhaka , Laksmipur, Bangladesh', 'Dhaka', null],
  ['Dhaka , Mirpur, Bangladesh', 'Dhaka', at('mirpur', 2.5)],
  ['Faridpur Rajbari , Kalukhali, Bangladesh', 'Rajbari', null],
  ['Madhabpur,B.para, Comilla, Bangladesh', 'Comilla', null],
  ['Mukthijudha Market (3rd Floor), Chak Bazar, Sadar, Lakshmipur, Bangladesh', 'Lakshmipur', null],
  ['shyampur,bazar 1204', 'Dhaka', null],
  ['মেম্বার বাড়ি, ভাঙ্গা প্রেস, কাজলা, যাত্রাবাড়ি, ঢাকা, Jatrabari, Bangladesh', 'Dhaka', at('jatrabari', 2)],
  ['Shantinogor, Sherpur, Bogura, Bangladesh', 'Bogra', null],
  ['Dattapara,Islampur,Tongi, Gazipur, Bangladesh', 'Gazipur', at('tongi', 3)],
  ['Level:6 Theme Omor Plaza, Opposite of Rajshahi New Market', 'Rajshahi', null],
  ['Sonargaon janopoth road, sec 12 Uttara. , Dhaka, Bangladesh', 'Dhaka', at('s12', 1.2)],
  ['Near Sea World Gate, Akbarshah, Chittagong, Bangladesh', 'Chittagong', null],
  ['Rupganj, Narayanganj, Dhaka , Dhaka, Bangladesh', 'Narayanganj', null],
  ['Tongi, Dhaka Division, Bangladesh', 'Gazipur', at('tongi', 3)],
  ['College Gate, Tongi, Dhaka, Bangladesh', 'Gazipur', at('tongi', 3)],
  // the right spot when several are named
  ['Level- 09, Green City Square, Holding- 750, Sat Mosjid Road, Dhanmondi, Dhaka, Bangladesh', 'Dhaka', at('dhanmondi', 2)],
  ['Uttara 3 No Sector Dhaka Bangladesh , Uttar Khan, Bangladesh', 'Dhaka', at('s3', 1.2)],
  ['Dakshinkhan,Uttara,Dhaka', 'Dhaka', at('dakshinkhan', 2)],
  ['23/D-1. Free school street . Panthapath .( opposite of Bashundhara city shopping mall) , Dhaka, Bangladesh', 'Dhaka', at('panthapath')],
  ['Block #D, Level #6, Shop #34, Bashundhara City Shopping Complex, Dhaka, Bangladesh', 'Dhaka', at('bashundharaCity', 1)],
  ['Office: 695/2/J ECB Chattar, Mirpur DOHS Road, Dhaka Cantonment, Dhaka-1206., Dhaka, Bangladesh', 'Dhaka', at('cantonment', 3)],
  ['Retroo Attire, Shop No:C-01, Level 01, Centrepoint, Airport Road, Uttara, Dhaka 1229, Bangladesh, Dhaka, Bangladesh', 'Dhaka', at('uttara', 3)],
  ['Middle Badda, Gulshan 1, Dhaka, Bangladesh', 'Dhaka', at('middleBadda', 2)],
  ['152/2/G, Green Road, Panthapath, Dhaka-1205, Dhaka, Bangladesh', 'Dhaka', at('panthapath')],
  ['3 floor,Dokan no.3/4 Ismail mansion, Gaussia, Elephant Road, Dhaka-1205, Dhaka, Bangladesh', 'Dhaka', at('elephantRoad')],
  ['Shop No 7 , Lokman Hosen Khan Market, Chan Mosjid , Kamrangirchar Dhaka 1211, Dhaka, Bangladesh', 'Dhaka', at('kamrangirchar', 2.5)],
  ['Ka-18/1 (1st floor), Rasulbag, Mohakhali, Dhaka, Bangladesh', 'Dhaka', [23.779, 90.405, 1.5]],
  ['purana paltan, Lane 21,7th floor Room 14', 'Dhaka', at('paltan')],
  // numbers: Mirpur sections, Uttara sectors, Gulshan 1/2, Nikunja 2
  ['Sen para Mirpur 10, Dhaka, Bangladesh', 'Dhaka', at('m10', 1.2)],
  ['Mirpur 1 Shah Ali girls school and college market , Dhaka, Bangladesh', 'Dhaka', at('m1', 1.2)],
  ['House 14, Lane 8, Block C, Mirpur 6, Dhaka, Bangladesh', 'Dhaka', at('m6', 1.2)],
  ['1st Floor, Ejab Islam Tower, Plot 08, Block A, Mirpur 11 (Metro Rail Pillar no 217), Dhaka, Bangladesh', 'Dhaka', at('m11', 1.2)],
  ['Gemcon Elmarcado, Lift: 9, Plot: 114, Senpara Parbata, Mirpur-10, Dhaka (Metro Rail Pillar: 256, Dhaka 1216, Dhaka, Bangladesh', 'Dhaka', at('m10', 1.2)],
  ['Shop #74 Level- 4 (Lift), Shah Ali Plaza, Mirpur- 10, Dhaka, Bangladesh', 'Dhaka', at('m10', 1.2)],
  ['Shop Address:House-12,Road-8,Line-2,block-A,Mirpur 11,Nannu market.pallabi, Dhaka, Bangladesh', 'Dhaka', at('m11')],
  ['Road 4, Rupnagar Abashik, mirpur-2, Dhaka, Bangladesh', 'Dhaka', at('m2')],
  ['House No-83, Road-31, Block-D, Ceramic Gate-er Dokkhin Pashe, Pallabi, Mirpur-12, Dhaka-1216. , Dhaka, Bangladesh', 'Dhaka', at('m12')],
  ['Avenue 2,Road Number-11,House Number-1269, Mirpur-12 DOHS Dhaka-1216, Mirpur, Bangladesh', 'Dhaka', at('mirpurDOHS')],
  ['Mirpur 11 Palash Nagar Navy Building, Dhaka, Bangladesh', 'Dhaka', at('m11', 1.2)],
  ['Romjannisa Supermarket 3rd floor, Sena nibash road, Mirpur 12, Dhaka, Bangladesh', 'Dhaka', at('m12', 1.2)],
  ['House 28 , Road 11, Block H, Mirpur 2 শেরে-বাংলা ক্রিকেট স্টেডিয়ামের দুই নাম্বার গেটের সামনে , Dhaka, Bangladesh', 'Dhaka', at('m2', 1.2)],
  ['Mirpur -2 Dhaka- Bangladesh , Dhaka, Bangladesh', 'Dhaka', at('m2', 1.2)],
  ['87space ( ৬ষ্ঠ তলা ) লিফটের ৫, মুক্তবাংলা শপিং কমপ্লেক্স, মিরপুর-১, Mirpur, Bangladesh', 'Dhaka', at('m1', 1.2)],
  ['House - 593, Road 9, Avenue 5, Mirpur DOHS, Dhaka 1216 , Dhaka, Bangladesh', 'Dhaka', at('mirpurDOHS')],
  ['Uttara, sector-9, Road 3F, house 18, Dhaka, Bangladesh, 1230', 'Dhaka', at('s9', 1.2)],
  ['House#Best way building(ific bank opposite )pakuriya bazar, Road-23, Sector#14, Uttara, Dhaka, Bangladesh, 1230, Dhaka, Bangladesh', 'Dhaka', at('s14', 1.2)],
  ['Sector 4, Uttara, Dhaka, Bangladesh', 'Dhaka', at('s4', 1.2)],
  ['House 45.Road. 2.Sector 9 Uttara Dhaka Bangladesh , Dhaka, Bangladesh', 'Dhaka', at('s9', 1.2)],
  ['Uttara 12no sector , Dhaka, Bangladesh', 'Dhaka', at('s12', 1.2)],
  ['House 37, Road 13, Sector 10, Uttara , Dhaka-1230, Dhaka, Bangladesh', 'Dhaka', at('s10', 1.2)],
  ['Hosen Tower (Lift-3, Floor-4, Housebuilding Bus Stand, Sector-07, Uttara, Dhaka, Bangladesh', 'Dhaka', at('s7', 1.2)],
  ['Sector- 12,Road- Sonargaon Janapath, House - 29 Floor 3 ( Riser ) , Uttara', 'Dhaka', at('s12', 1.2)],
  ['sector 9, Uttara, Dhaka, Abdullapur, Bangladesh', 'Dhaka', at('s9', 1.2)],
  ['House no 33 Garib E Newaz Avenue sec 11. Uttara Dhaka, Dhaka, Bangladesh', 'Dhaka', at('s11', 1.2)],
  ['Bayer CropScience Limited, Bangladesh Update Tower (Level-06), Plot #01, Shahjalal Avenue, Sec # 06, Uttara Model Town, Dhaka - 1230. TNT: +8802-48954020 (Fax & ISD), 48955403, Dhaka, Bangladesh', 'Dhaka', at('s6', 1.2)],
  ['Uttora sector 11, road 4, Dhaka 1230', 'Dhaka', at('s11', 1.2)],
  ['house 44,Sonargaon Janapath road,sector 09, Uttarati, Bangladesh', 'Dhaka', at('s9', 1.2)],
  ['সোনারগাঁও জনপদ রোড বাড়ি ২৪ রোড ২ সেক্টর ১১, Dhaka, Bangladesh', 'Dhaka', at('s11', 1.5)],
  ['House-28, Road-09, Nikunjo-2, Dhaka, Bangladesh', 'Dhaka', at('nikunja2')],
  ['ঢাকা গুলসান ১ রোড ১৪ হাউস ৫০ , Dhaka, Bangladesh', 'Dhaka', at('gulshan1', 2)],
  // spellings
  ['Pallobi, Dhaka', 'Dhaka', at('pallabi')],
  ['Ground Floor, Baitus Shifa Jame Mosque, Porbat Nagar, Hazi Market, Pallobi, Dhaka, Bangladesh', 'Dhaka', at('pallabi', 2)],
  ['Hatirpool, Dhaka', 'Dhaka', at('hatirpool')],
  ['Dhaka hatir pull , Dhaka, Bangladesh', 'Dhaka', at('hatirpool')],
  ['hatirpool, boter goli 396 house, Dhaka , Dhaka, Bangladesh', 'Dhaka', at('hatirpool')],
  ['Naharplaza, Hatirpool, Dhaka, Dhaka, Bangladesh', 'Dhaka', at('hatirpool')],
  ['Shop No: 4/33 (3rd Floor), Eastern Plaza Shopping Complex, Hatirpool, Dhaka, Bangladesh', 'Dhaka', at('hatirpool')],
  ['Bashundara RA, Dhaka', 'Dhaka', at('bashundharaRA', 2.5)],
  ['Rupayan shopping square, 2nd floor, Bashundara RA, Dhaka, Bangladesh', 'Dhaka', at('bashundharaRA', 2.5)],
  ['Bismillah plaza ( 1st floor) , Plot-1317 Block - I , Road - 30/31 Bashundara R/A, Dhaka-1291, Dhaka, Bangladesh', 'Dhaka', at('bashundharaRA', 2.5)],
  ['Rupayan Shopping Square, Floor # E11, Plot # 02, Sayem Sobhan Anvir Road, Bashundhara R/A, Dhaka, Bangladesh', 'Dhaka', at('bashundharaRA', 2.5)],
  ['purana palton Dhaka bangladesh', 'Dhaka', at('paltan')],
  ['2nd Floor,Dr.Nawab Ali Tower,24 Purna palton, , Dhaka, Bangladesh', 'Dhaka', at('paltan')],
  ['২/ক হাজী দিলগনি মার্কেট, কাটাশুর রোড, মোহাম্মাদপুর, ঢাকা-১২০৭, Dhaka, Bangladesh', 'Dhaka', at('mohammadpur', 2)],
  ['All-Burini Hospital.Mohammedpur , Dhaka, Bangladesh', 'Dhaka', at('mohammadpur', 2)],
  ['69/5,ka-2,Kadamtola,Basaboo,Dhaka-1214, Dhaka, Bangladesh', 'Dhaka', at('basabo')],
  ['Micare Health & Research,  Shamoly Cinema Hall Building Complex, Ring Rd, Dhaka 1207, Dhaka, Bangladesh', 'Dhaka', at('shyamoli')],
  ['43/2, Ring Road, Shyamoli,Dhaka-1207, Dhaka, Bangladesh', 'Dhaka', at('shyamoli')],
  ['Astro : Shop No 32,32/A, 32/B  Center Point Shopping Mall (Label-2) Siddheswari Malibag,  Mouchak Dhaka-1217.', 'Dhaka', at('siddheshwari')],
  ['Tejgaoun, Dhaka, Bangladesh', 'Dhaka', at('tejgaon', 2.5)],
  ['Gopibug, rk mishon road, Dhaka, Dhaka, Bangladesh', 'Dhaka', at('gopibagh')],
  ['Razarbag, Dhaka, Bangladesh', 'Dhaka', at('rajarbagh')],
  ['Unit C, M L Village (6th Floor) No 147, Shanti Nagor, (Near Eastern Plus Shopping Complex) , Dhaka, Bangladesh', 'Dhaka', at('shantinagar')],
  ['541-542, Ferajitola, Solmaith, Vatara, Dhaka, Dhaka, Bangladesh', 'Dhaka', at('bhatara', 2)],
  ['50, Shop No-B/6, Norendranath Bosak Lane,Boiler Market, Nobabpur, Dhaka, Bangladesh', 'Dhaka', at('nawabpur')],
  ['Banglabazer , Dhaka, Bangladesh', 'Dhaka', at('banglabazar', 1.2)],
  ['luxmibazer, Dhaka, Bangladesh', 'Dhaka', at('lakshmibazar')],
  ['Shop No 4, Level 4 (Lift 3), Newmarket City Complex, Bissash Builders, 44/1 Rahim Squire, Newmarket, Dhaka -1205, Dhaka, Bangladesh', 'Dhaka', at('newMarket')],
  ['Kataban Road, Dhaka, Bangladesh', 'Dhaka', at('katabon')],
  ['Takerhaty, Kamrangir chore,Dhaka 1211,Bangladesh.', 'Dhaka', at('kamrangirchar', 2.5)],
  // landmarks and roads
  ['Dhaka Medical College Hospital, Dhaka, Bangladesh', 'Dhaka', at('dmch', 1)],
  ['Faculty of Business Studies, University of Dhaka, Dhaka, Bangladesh', 'Dhaka', at('du', 2)],
  ['New Super Market, Baitul-Mukarram, Dhaka, Bangladesh', 'Dhaka', at('baitulMukarram')],
  ['সেনতারা গ্র্যান্ড বিল্ডিং, ৩য় তলা, প্লট নং: ১৪৪ ও ১৪৪/১, গ্রীন রোড, Dhaka, Bangladesh', 'Dhaka', at('greenRoad', 2)],
  ['114 Kazi Nazrul Islam Ave, Dhaka 1205', 'Dhaka', at('kniAve1205', 2.5)],
  ['21/3, Courthouse Street, Dhaka, Bangladesh', 'Dhaka', at('courthouse', 2.5)],
  ['1/2, Nazimuddin Road, Dhaka.', 'Dhaka', at('nazimuddin', 2)],
  ['Shop-726, Level-07, Multiplan Computer City Center, New Elephant Rd, Dhaka 1205, Dhaka, Bangladesh', 'Dhaka', at('elephantRoad')],
  ['Shuvastu Tower Goli, Elephant road, Dhaka, Bangladesh', 'Dhaka', at('elephantRoad')],
  ['199/1 A Old Kachukhet, Mili Super Market, Dhaka, Bangladesh', 'Dhaka', at('kachukhet', 2)],
  // postcodes
  ['Plot 1, Road 13, Rajlokkhi, Dhaka 1230', 'Dhaka', at('uttara', 3)],
  ['5 Bir Uttam Mir Shawkat Sarak, Dhaka 1212, Dhaka, Bangladesh', 'Dhaka', [23.785, 90.415, 3]],
  ['155/2/D, Mollah Para Bou Bazar Taltola, Dhaka 1207, Dhaka, Bangladesh', 'Dhaka', at('mohammadpur', 3)],
  ['104 2 Palash Nagar Road 1216 Dhaka Bangladesh, Mirpur, Bangladesh', 'Dhaka', at('mirpur', 2.5)],
  // plain neighbourhoods (worked before, must keep working)
  ['কওমি মার্কেট-Quami Market, 65, 1 Paridas Rd, Banglabazar, Dhaka 1100, Dhaka, Bangladesh', 'Dhaka', at('banglabazar', 1.2)],
  ['Rahmania International Complex - Central Inn ( Luxury Boutique Hotel & Suites ) Level - 13th Zen Spa & Salon, 28/1/C, Toyenbee Circular Road, Motijheel, Dhaka-1000, Dhaka, Bangladesh', 'Dhaka', at('motijheel')],
  ['plot 277 , block \\c, khilgaon dhaka 1219, Dhaka, Bangladesh', 'Dhaka', at('khilgaon')],
  ['926/C, Khilgaon Taltola, Dhaka, Dhaka, Bangladesh', 'Dhaka', at('khilgaon')],
  ['Ecovillage BulBul, AK Khan Building. House- 14/3/A (6th floor) Flat #6B, Rayer Bazar- khelar math, West Dhanmondi, Dhaka 1207. , Dhaka, Bangladesh', 'Dhaka', at('rayerBazar', 2)],
  ['Kathalbagan,Kolabagan,Dhaka 1000, Dhaka, Bangladesh', 'Dhaka', at('kathalbagan')],
  ['Chowdhury Complex (6th Floor), House #93/2, New Airport Road, Kakoli, Banani, Dhaka-1213, Bangladesh, Dhaka, Bangladesh', 'Dhaka', at('banani')],
  ['House- 72, Block- B, Banani Model Town. Dhaka 1213.', 'Dhaka', at('banani')],
  ['House-71,Road-04,Block-C,Banani, Dhaka, Bangladesh', 'Dhaka', at('banani')],
  ['Housebuilding, Uttara Dhaka-1230, Dhaka, Bangladesh', 'Dhaka', at('houseBuilding', 2)],
  ['বিশ্বব্যাংক E-32 আগারগাঁও, শেরে বাংলা নগর, ঢাকা 1207', 'Dhaka', at('agargaon')],
  ['53/1 SK Dash Road, Vatti Khana, Gendaria, Dhaka-1204, Dhaka,, Dhaka, Bangladesh', 'Dhaka', at('gendaria')],
  ['begom bazar mor, balughat, kurmitola , Dhaka, Bangladesh', 'Dhaka', at('kurmitola', 3)],
  ['Bismillah Tower (North Gate No.2), T Point Market, Shop No. B2 (MIXED POINT), Chawkbazar, Dhaka, Dhaka, Bangladesh', 'Dhaka', at('chawkbazar')],
  ['5 Champatali Lane, Chawk Bazar, Dhaka, Bangladesh', 'Dhaka', at('chawkbazar')],
  ['Banasree, R#4, Block # G, Dhaka, Bangladesh', 'Dhaka', at('banasree')],
  ['East Rampura, Moolah Bari Bazar, , Dhaka, Bangladesh', 'Dhaka', at('rampura', 2)],
  ['Rajlaxmi, Uttara', 'Dhaka', at('uttara', 3)],
  ['New Chamber Address: 21/4-A (Lift 5), Road No. 02, IFIC Bank Tower, Jigatala Bus Stand, Dhanmondi, Dhaka. Open daily from 4 PM to 10 PM., Dhaka, Bangladesh', 'Dhaka', at('jigatola')],
  ['Aga Sadek Road, Nazira Bazar, Bangshal, Dhaka, Bangladesh', 'Dhaka', at('bangshal')],
  ['Jatrabari, , Dhaka, Bangladesh', 'Dhaka', at('jatrabari')],
  ['37, Khan ABC Tradeplex, Dhanmondi , Dhaka, Bangladesh', 'Dhaka', at('dhanmondi', 2)],
  ['Chandiwala Mansion, House no 32, 2nd floor, Road No. 11, Block: G, Banani. (at the intersection of road 8 & 11), Banani, Dhaka, Dhaka Division, Bangladesh', 'Dhaka', at('banani')],
  ['House #39, Road #103, Sector: #11 (300 feet After 3 no Underpass) Banglobari, Purbachal. , Dhaka, Bangladesh', null, at('purbachal', 5)],
  ['keraniganj,dhaka., Dhaka, Bangladesh', 'Dhaka', null],
  ['৩য় তলা, চাঁন তাঁরা টাওয়ার, কদমতলী (টাইলস মার্কেট)বেগুন বাড়ী ব্রীজ সংলগ্ন,কেরানীগঞ্জ, ঢাকা, Dhaka, Bangladesh', 'Dhaka', null],
  // other districts
  ['Ramngor Monipuri para Sreemangal , Sylhet, Bangladesh', 'Maulvibazar', at('sreemangal', 5)],
  ['45/1, Roy Road, Senpara, RANGPUR., Rangpur, Bangladesh', 'Rangpur', null],
  ['Pranto Specialized Hospital,Medical College gate, Charpara,Mymensingh , Mymensingh, Bangladesh', 'Mymensingh', null],
  ['Gazi Mahal, Chandmari Chowrasta, Opposit to the Chandmari Fasih Jame Mosque, Chandmari, Barishal., Barisal, Bangladesh', 'Barisal', null],
  ['Line- 01, House No-02, New A Block, Artillery Road, Chittagong, Bangladesh', 'Chittagong', null],
  ['Narayanganj Chittagong rood madani nogor', 'Narayanganj', null],
  ['Jess Tower, M.K Road, Jessore, Bangladesh', 'Jessore', null],
  ['30, KDA Approch Road, Khulna, Bangladesh', 'Khulna', null],
  ['Satkhira Sador Satkhira, Satkhira, Bangladesh', 'Satkhira', null],
  ['shahzadpur Sirajganj Bangladesh , Shahzadpur, Bangladesh', 'Sirajganj', null],
  ['শাহজাদপুর সিরাজগঞ্জ , Sirajganj, Bangladesh', 'Sirajganj', null],
  ['popular diagnostic centre bogra, Bogura, Bangladesh', 'Bogra', null],
  ['Champacknagar, Adarsha Sadar, Comilla, Bangladesh', 'Comilla', null],
  ['House: 487/2, Nazrul Avenue, Kandirpar, Cumilla, Comilla, Bangladesh', 'Comilla', null],
  ['1110/3 Bagmara rode,Mymensingh. , Mymensingh, Bangladesh', 'Mymensingh', null],
  ['মাটিকাটা বাজার ভূয়াপুর, Tangail, Bangladesh', 'Tangail', null],
  ['24 A, Kumarpara , Sylhet, Bangladesh', 'Sylhet', null],
  ['510, Apon Villa, Bakalia access road , Chandanpura ,Chittagong, Chittagong, Bangladesh', 'Chittagong', null],
  ['Mawna Chowrasta, Gazipur, Bangladesh, Gazipur, Bangladesh', 'Gazipur', null],
  ['167/3, (ka), Sher-E-Bangla Road,Gallamari, Khulna, Bangladesh', 'Khulna', null],
  // nothing more than a district: the district, never a made-up spot
  ['Road No 3, Dhaka, Bangladesh', 'Dhaka', null],
  ['Dhaka Bangladesh =01871922331, Dhaka, Bangladesh', 'Dhaka', null],
];

export function score() {
  const bad = [];
  for (const [addr, dist, spot] of CASES) {
    const g = locate(addr);
    const got = g ? `${DISTRICTS[g.dist].en} ${g.lat.toFixed(4)},${g.lng.toFixed(4)} ${g.prec}` : 'nothing';
    if (!g) { bad.push(`${addr}\n    → nothing, want ${dist}`); continue; }
    if (dist && DISTRICTS[g.dist].en !== dist) { bad.push(`${addr}\n    → ${got}, want ${dist}`); continue; }
    if (spot) {
      const d = km([g.lat, g.lng], spot);
      if (d > spot[2]) bad.push(`${addr}\n    → ${got}, ${d.toFixed(1)} km from the right spot (≤ ${spot[2]})`);
    }
  }
  return { total: CASES.length, ok: CASES.length - bad.length, bad };
}

test('real addresses land in the right district and near the right spot', () => {
  const { total, ok, bad } = score();
  if (bad.length) console.log(`${ok}/${total} right. Wrong:\n  ${bad.join('\n  ')}`);
  // a few are honestly ambiguous; nearly all must be right
  assert.ok(ok / total >= 0.93, `${ok}/${total} right`);
});
