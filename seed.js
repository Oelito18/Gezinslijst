// Startgegevens: worden één keer in de database gezet als de gezinscode wordt aangemaakt.

export const SEED_PEOPLE = ['Olivier', 'Vriendin'];

const SHOP_CATS = [
  ['Fruit & Groenten', '🍎'], ['Brood & Zuivel', '🥛'], ['Vlees & Vis', '🥩'],
  ['Ingrediënten & Kruiden', '🧂'], ['Diepvries', '🧊'], ['Dranken', '🧃'],
  ['Snacks', '🍫'], ['Huishouden', '🧽'], ['Verzorging & Gezondheid', '🧴'],
  ['Aanbiedingen', '🏷️'], ['AH', '🔵'], ['Hoogvliet', '🟡'],
];

export const SEED_LISTS = [
  { key: 'shop', name: 'Shoppen', emoji: '🛒', kind: 'shop', pinned: true, cats: SHOP_CATS },
  { key: 'todo', name: 'To Do', emoji: '✅', kind: 'tasks', pinned: true, cats: [] },
  { key: 'staples', name: 'Standaard bs', emoji: '🔁', kind: 'staples', target: 'shop', cats: [] },
  { name: 'Drogist', emoji: '💊', kind: 'shop', cats: [] },
  { name: 'Action', emoji: '🛍️', kind: 'shop', cats: [] },
  { name: 'Amazon', emoji: '📦', kind: 'shop', cats: [] },
  { name: 'Toko/Turk', emoji: '🌶️', kind: 'shop', cats: [] },
  { name: 'Voorraad', emoji: '🏠', kind: 'shop', cats: [] },
];

// Standaard boodschappen: [naam, categorie in Shoppen]
export const SEED_STAPLES = [
  ['Brood', 'Brood & Zuivel'], ['Melk', 'Brood & Zuivel'], ['Magere kwark', 'Brood & Zuivel'],
  ['Vleeswaren', 'Vlees & Vis'], ['Kaas', 'Brood & Zuivel'], ['Eieren', 'Brood & Zuivel'],
  ['Boter', 'Brood & Zuivel'], ['Bananen', 'Fruit & Groenten'], ['Koffie', 'Dranken'],
  ['Wc-papier', 'Huishouden'],
];

export const SEED_RECIPES = {
  'Wereldkeuken & bowls': [
    'Mediterraanse ovenschotel', 'Noedels met tahini, sojasaus, crispy chicken oil', 'Creamy garlic udon noedels',
    'Noedelbowl', 'Kikkererwten masala', 'Aziatische steak groenten bowl', 'Bibimbap', 'Gourmet',
    'Loaded fries rendang', 'Griekse bowl met kipballen', 'Loaded fries Griekse stijl', 'Moussaka',
    'Gyros met metaxasaus', 'Spinazie a la crème', 'Dürum', 'Turkse pizza', 'Bara', 'Pad thai',
    'Bao met hete kip/tempeh', 'Koreaanse corndog', 'Dumplings', 'English breakfast',
    'Camembert uit oven', 'Kaasplankje', 'Kaasfondue',
  ],
  'Latijns-Amerikaans': [
    'Beef chimichurri', 'Asado', 'Tamales', 'Arepas', 'Ceviche', 'Mexicaanse ovenschotel', 'Nachos',
    'Fajitas', 'Tacos', 'Enchiladas', 'Burritos', 'Quesadillas met kaas/gehakt/kip/groenten', 'Empenadas',
  ],
  'Hartige taart & quiche': [
    'Stoofvleespasteitjes met gorgonzola', 'Mini quiche', 'Hartige taart kikkererwt bodem', 'Quiche lorraine',
  ],
  'Indonesisch': [
    'Daging roedjak', 'Tahoe ketjap', 'Sambal goreng tempeh', 'Ikan bakar', 'Urap urap', 'Smoor terong',
    'Jackfruit rendang', 'Rijsttafel', 'Sajoer boontjes', 'Bami goreng', 'Gado gado',
    'Sambal goreng telor (ei in boemboe)', 'Babi pangan', 'Babi ketjap', 'Ajam semoor', 'Ajam paniki', 'Rendang',
  ],
  'Pasta': [
    'Orzosalade met zalm', 'Gnocci in blauwekaassaus', 'Ravioli ovenschotel', 'Mac en cheese met prei en broccoli',
    'Ravioli', 'Lasagne ricotta en spinazie', 'Lasagne met bechamelsaus', 'Lasagne', 'Tortellini',
    'Pasta geblende doperwt, cashew, tahini', 'Pasta boursin champ spinazie', 'Pasta met salieboter',
    'Pasta carbonara', 'Pasta puttanesca', 'Pasta spinazie-cashew met champ', 'Pasta pesto', 'Pasta rode saus',
    'Pasta witte saus', 'Pasta aglio e olio',
  ],
  'Vis': [
    'Moqueca', 'Vistaart', 'Thaise pittige mihoen en garnalen in kokos', 'Haring', 'Tonijnsteak',
    'Pasta zeevruchten', 'Zalm', 'Dorade', 'Spaghetti met doperwtensaus en zalm', 'Pangasius met dille en citroen',
    'Garnalen', 'Mosselen',
  ],
  'Brood, wraps & burgers': [
    'Portobello hamburger', 'Naan met vulling', 'Italiaanse plaatpizza', 'Wraps met crispy kippendij en boerenkool',
    'Pita falafel tzaziki', 'Pita kaas', 'Pita shoarma', '(Zelfgemaakt) Libanees brood met vulling',
    'Broodje hamburger', 'Korean chicken burger', 'Griekse hamburgerbroodjes',
  ],
  'Vlees & kip': [
    'Stoofpot rundvlees en pompoen', 'Pollo limón', 'Kipfilet citroen dille', 'Beef teriyaki bowl',
    'Chili con carne', 'Sticky chicken', 'Peking eend', 'Beef Shanghai', 'Saltimbocca', 'Kip jambalaya',
    'Gehaktballetjes in (pittige) tomatensaus', 'Coq au vin', 'Boeuf bourguignon', 'Beef Stroganoff', 'Hachee',
    'Stoofvlees', 'Gyros', 'Braadworst/currywurst', 'Wiener schnitzel', 'Kipsaté in satésaus',
    'Chicken tenders/drumstick', 'Kippenpoot uit oven', 'Spareribs', 'Rollade', 'Beenham', 'Lamskoteletjes',
  ],
  'Soep': [
    'Aardappelsoep', 'Maissoep', 'Borsjtsj', 'Goulash', 'Bruine bonensoep', 'Mosterdsoep',
    'Knolselderijsoep met forel', 'Prei blauwe kaassoep', 'Champignonsoep', 'Paprikasoep', 'Venkelsoep',
    'Pittige vissoep', 'Witte aspergesoep', 'Soto ajam', 'Bloemkool-pastinaaksoep', 'Pho', 'Pompoensoep (pittig)',
    'Hot pot', 'Noedelsoep met ei', 'Uruguayaanse soep', 'Groentesoep', 'Tomatensoep', 'Uiensoep',
    'Courgettesoep', 'Gele curry soep', 'Erwtensoep', 'Courgette-komkommer gazpacho', 'Gazpacho', 'Linzensoep',
  ],
  'Salade': [
    'Salade van cherrytomaat, avocado, rode ui, verse jalapeño, koriander, knoflook, pistachenootjes en citroensap',
    'Salade van broccoli, spruitjes, kikkererwten, zoete aardappel, tahinidressing',
    'Salade van zoete aardappel (overgeroosterd), gekaramelliseerde rode ui, rauwe spinazie, peterselie, romige geitenkaas, balsamico',
    'Salade van komkommer, avocado, sjalot, dille en feta',
    'Salade van broccoli, wortel, rode ui, kikkererwt, koriander met dressing (tahini, mosterd, citroensap, honing, komijn, water)',
    'Salade van ovengeroosterde blokjes kriel, wortel, courgette en knoflook',
    'Salade van komkommer, feta, rode ui',
  ],
};
