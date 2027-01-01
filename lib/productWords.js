// Everyday products of a market and the ways shops write them, for lib/productNameCore.js (only the admin's Trending page).
// One line is one product: "Name shown: other ways to write it". A two-word way is written with _. Plurals in -s, capital letters, double letters,
// Hindi and Gujarati letters that sound the same (टमाटर = tamatar) and small typing mistakes need no entry of their own.

/** Says nothing about what the product is: quantities, packing, praise, sizes, colours, little words. */
export const DROP = `
kg kgs kilo kilogram gm gms gram grams g mg ml ltr litre liter litres l lb dozen dozens darjan darzan doz pc pcs piece pieces pis nang nag pack packs packet packets pkt pouch bunch judi jhudi peti jodi pair pairs combo offer offers deal deals sale discount off rs rupees rupee rupiya inr mrp only just price rate each per free buy get flat upto up to
quarter half full adha aadha sava single double triple mini small medium large big xl xxl xxxl xs size sizes nano jumbo regular family king queen king_size inch cm mm mtr meter metre feet ft no number
fresh taza tazi taaza tajo taji tajja taju new naya nayi navu navi nava best top good great super superb fine quality premium deluxe special spl spcl original pure asli desi organic natural branded brand imported export surplus latest stylish fancy trendy designer party casual daily fashionable beautiful sundar mast ekdum jordar jabardast classic royal regular normal plain simple first class a1 no1 grade export_quality wholesale retail stock arrival arrivals today todays aaj aajnu aajna morning evening ripe pakka paka pakela mithi mitha mithu tasty delicious yummy swadisht hot garam garama cold thanda thandu crispy crunchy soft juicy spicy tikha tikhu teekha homemade home_made ghar handmade machine_made local famous branded assorted mix mixed all any type types variety varieties different various set sets box boxes plate plates full_plate bowl cup cups tray items item product products things
red green white black silver gold golden double blue yellow pink purple brown grey gray golden maroon navy multicolour multicolor color colour colors colours colourful rang laal lal lila leela lilu safed kala kalu kali pila pilu peela hara hari gulabi dhola dholi
men mens man women womens woman ladies lady gents ledij boy boys girl girls kid kids children child unisex adult bachcha bachha bacha
the a an of in on at from by to and or is are for with n ka ki ke ko se me mein nu na ni no ne che hai wala wali wale walo vala vali vale valu valo 
का की के को से में है वाला वाली वाले ताजा ताज़ा ताजी ताजे नया नई किलो ग्राम दर्जन लाल हरा हरी सफेद काला काली पीला मीठा मीठे मीठी गरम ठंडा
નું ના ની નો ને થી માં છે વાળા વાળું વાળી તાજા તાજી તાજું તાજો નવું નવી કિલો ગ્રામ ડઝન નંગ લાલ લીલા લીલી લીલું સફેદ કાળા કાળી મીઠા મીઠી ગરમ ઠંડુ ઠંડી દેશી देसी
`;

/** Which kind or from where: also left out, but a name that has nothing else keeps it. */
export const VARIETY = `
kashmir kashmiri kashmere kasmiri kashimir kashimiri shimla simla himachal himachali kinnaur kinnauri kullu ooty nasik nashik nagpur nagpuri ratnagiri ratnagri devgad gir gujarat gujarati rajasthani jaipuri jaipur punjabi amritsari bengali bangali banarasi banarsi benarasi kolhapuri kolapuri lucknowi lakhnavi hyderabadi madrasi mysore mysuri delhi mumbai bombay surti surat kathiyawadi kathiawadi kutchi kachchhi bhavnagari rajkot ahmedabadi amdavadi italian chinese american australian washington iran irani turkey korean japanese indian china thai arabian afghani
alphonso alfonso hapus hafus haphus langda langra dasheri dussehri totapuri badami rajapuri payri kesar gala fuji royal_gala robusta yelakki cavendish jyoti jyothi pukhraj hybrid basmati kolam sona masoori masuri jeerasar jirasar indrayani krishna sharbati sihori lokwan tukda gavran seedless kabuli
cotton silk georgette chiffon rayon crepe linen khadi woolen woollen leather lether rubber plastic steel stainless copper brass wooden wood clay mitti ceramic melamine rexine velvet net satin print printed block bandhani bandhej patola ajrakh embroidery embroidered chikan chikankari zari party_wear office wedding bridal digital wireless bluetooth wired rechargeable electric automatic manual portable foldable waterproof magnetic
veg nonveg vanilla schezwan szechwan hakka tandoori mughlai jain amul haldiram balaji britannia parle nestle lays cadbury dove lux dettol lifebuoy samsung vivo oppo redmi realme mi boat noise nokia bata nike adidas puma
कश्मीरी शिमला देशी નાસિક કાશ્મીરી હાફુસ
`;

/** Says little alone: what it is of belongs to the name ("hair oil", "phone cover"). Words joined with = mean the same. */
export const KEEP_PAIR = `
oil=tel powder=paudar=bhuko cream lotion cover=kavar=case water machine stand=holder seed=beej=biyan paste gel spray cutter=slicer=peeler rack hanger protector=guard wire polish
leaves=patta plant=tree sauce kit cloth cleaner strap organizer filter part
`;

export const PRODUCTS = {
 vegetables: `
Apple: seb safarjan sev_apple apples सेब સફરજન
Custard apple: sitafal sitaphal seetaphal shareefa sharifa
Pineapple: ananas pine_apple
Wood apple: woodapple kotha_fruit kavath kaith
Banana: elaichi_banana elaichi_kela yelakki_banana kela kele keda kera kelaa केला કેળા
Raw banana: kacha_kela kachha_kela green_banana kachi_keli
Mango: kesar_mango kesar_keri kesar_aam aam keri kerry ambo aamba mangoes केरी आम કેરી
Raw mango: kairi kachi_keri kacha_aam kachhi_keri green_mango kacchi_kairi
Orange: santra santara narangi naarangi संतरा સંતરા નારંગી
Mosambi: mausambi mosambi sweet_lime musambi
Grapes: angoor angur draksh drax daraksh grape દ્રાક્ષ अंगूर
Pomegranate: anar anaar dadam daadam દાડમ
Papaya: papita papaiya papaiyu popaiyu papayu પપૈયું પપૈયા
Guava: amrud amrood jamfal jamfad jamrukh જામફળ
Watermelon: tarbooz tarbuj tarbuch tarabuch kalingar water_melon તરબૂચ
Muskmelon: kharbuja kharbooja shakkarteti sakkarteti teti musk_melon શક્કરટેટી
Strawberry: strawberries straberry stroberi
Kiwi: kiwi_fruit
Dragon fruit: kamalam dragonfruit
Chikoo: chiku chikku sapota cheeku ચીકુ
Pear: nashpati naspati
Peach: peaches
Plum: aloo_bukhara alubukhara
Litchi: lychee lichi leechi
Cherry: cherries
Jamun: jambu jamoon રાવણાં
Dates: khajur khajoor kharek date
Coconut: nariyal nariyel naliyer shrifal sriphal coco_nut નાળિયેર
Coconut water: nariyel_pani naryal_pani nariyal_pani naliyer_pani nariyal_paani green_coconut tender_coconut tender_coconut_water green_coconut_water coconut_pani
Fig: anjeer anjir figs
Amla: amala aamla gooseberry
Ber: borr
Sugarcane: ganna sherdi sugar_cane
Fruit: fruits fal phal fresh_fruit mixed_fruit fruit_basket ફળ फल
Tomato: tamatar tameta tamato tometo tamta tamata tomatoes ટામેટા ટમેટા टमाटर
Potato: aloo alu aaloo bataka batata bateta batate potatoes बटाटा બટાકા બટેટા
Sweet potato: shakkariya shakarkand shakariya shakarkandi
Onion: pyaz pyaaz pyaj piyaz kanda kaanda dungli dungri dungali dungari ડુંગળી प्याज કાંદા
Spring onion: lili_dungli hari_pyaz green_onion leeli_dungli
Garlic: lahsun lasan lasun lehsun lashan લસણ
Ginger: adrak adarak aadu અદરક આદુ
Chilli: mirch mirchi marcha marchu chili chilly chillies green_chilli hari_mirch lila_marcha મરચાં મરચા મરચું
Lemon: nimbu limbu nimboo leebu lime lemons લીંબુ
Coriander: dhania_patta dhaniya_patta dhania dhaniya kothmir kothmeer kothmbir dhana cilantro કોથમીર ધાણા
Mint: pudina phudina fudino pudino fudina ફુદીનો
Curry leaves: kadi_patta kadhi_patta limdo mitho_limdo meetha_neem mitha_limdo
Spinach: palak paalak bhaji_palak પાલક
Fenugreek seeds: methi_dana methi_seeds methi_na_dana
Fenugreek: methi methi_bhaji મેથી
Cabbage: kobi kobij patta_gobhi patta_gobi pattagobi band_gobi kobich કોબી કોબીજ
Cauliflower: gobi gobhi phool_gobi phool_gobhi fulavar fulgobi phulgobi flower_gobi fulaver ફુલાવર ફ્લાવર
Broccoli: brocoli
Carrot: gajar gaajar ગાજર
Radish: mooli muli mula muda મૂળા
Beetroot: chukandar beet beat_root beet_root બીટ
Turnip: shalgam
Cucumber: kheera khira kakdi kakadi kakri કાકડી
Brinjal: baingan began ringan ringna ringda eggplant aubergine bengan baigan રીંગણ રીંગણા
Okra: bhindi bhinda bhindo bhindy lady_finger ladyfinger ladies_finger ભીંડા ભીંડો
Capsicum: shimla_mirch simla_mirch bell_pepper simla_marcha shimla_marcha
Peas: matar mutter vatana watana vatanaa green_peas pea વટાણા
Beans: french_beans fansi phansi 
Cluster beans: guvar gavar gawar guar ગુવાર
Papdi beans: valor surti_papdi valor_papdi tuver_lilva
Pigeon peas: tuver tuvar_lilva lilva
Bottle gourd: lauki doodhi dudhi dudhee ghiya દૂધી
Bitter gourd: karela karelu karelaa kareli કારેલા
Ridge gourd: turai turia turiya tori torai galka તુરિયા
Ivy gourd: tindora tindola tindoda tendli kundru ghiloda giloda ટીંડોળા
Pointed gourd: parwal parval parwar પરવળ
Pumpkin: kaddu kolu kohlu kadoo sitafal_kaddu કોળું
Drumstick: saragva saragvo sargavo saragwa drum_stick saijan sahjan moringa સરગવો
Mushroom: mashroom khumbh
Corn: makai makkai makka bhutta sweet_corn maize butta corn_cob મકાઈ
Yam: suran jimikand ratalu
Taro: arbi arvi alvi colocasia
Dill: suva sua suva_bhaji
Lettuce: salad_patta
Vegetables: vegetable sabji sabzi shaak shak shakbhaji sak sabjiya fresh_vegetables mix_vegetable tarkari શાક શાકભાજી सब्जी सब्ज़ी`,
 food: `
Samosa: samosas samosha samose સમોસા
Kachori: kachauri kachodi kachoris
Vada pav: vara_pav vada_pau vadapau vadapav wada_pav vada_pao wadapav vada_paav વડાપાવ
Pav bhaji: pavbhaji pao_bhaji paav_bhaji bhaji_pav bhaji_pau pau_bhaji
Dabeli: kutchi_dabeli dabelli
Pani puri: panipuri golgappa golgappe gol_gappa gol_gappe puchka pakodi_puri paani_puri pani_poori fulki પાણીપુરી
Bhel: bhel_puri bhelpuri bhelpoori
Sev puri: sevpuri
Dahi puri: dahipuri dahi_poori
Ragda pattice: ragda ragda_petis ragda_patties ragda_patis
Chaat: chaats chaat_papdi papdi_chaat papdi_chat aloo_chaat aloo_chat basket_chaat
Dahi vada: dahivada dahi_bhalla dahi_wada dahi_bada
Vada: wada medu_vada meduvada batata_vada bataka_vada mendu_vada
Dosa: dhosa dosai masala_dosa ઢોસા
Idli: idly idali idlis idli_sambar idli_sambhar
Uttapam: uttappam utapam
Dhokla: dhokala dhokda khatta_dhokla ઢોકળા
Khaman: khamman nylon_khaman ખમણ
Khandvi: khandavi
Handvo: handva
Thepla: methi_thepla thepda
Fafda: fafada phafda
Fafda jalebi: jalebi_fafda
Gathiya: ganthiya gathia gaanthiya ગાંઠિયા
Khichu: khichiyu
Bhajiya: bhajia bhajiyas pakora pakoda pakode bhajiye pakodi pakodas gota dalvada dal_vada ભજીયા ભજિયા
Khakhra: khakhara khakhras khakra
Papad: papadum papadam pappad
Namkeen: farsan chevdo chivda chevda bhujia sev bhujiya bhusu ચેવડો સેવ
Chips: wafers wafer vefar vefer potato_chips banana_wafer banana_chips
Popcorn: pop_corn makai_dhani
French fries: fries finger_chips frenchfries
Pizza: pizzas piza pitza
Burger: burgers bargar vada_burger
Sandwich: sandwhich sandwitch sendvich sandwiches senwich sendwich
Frankie: franky kathi_roll wrap frankies
Hot dog: hotdog
Momos: momo momoz
Noodles: noodle nudals chowmein chow_mein chowmin maggi maggie magi hakka_noodles
Manchurian: manchuriyan gobi_manchurian
Fried rice: friedrice
Spring roll: springroll spring_rolls
Pasta: macaroni pastas
Soup: soups
Paratha: parotha parathas parantha prantha parontha
Roti: chapati chapatti fulka phulka rotli rotla bajra_rotla rotlo
Naan: butter_naan kulcha
Puri bhaji: poori_bhaji puri_shaak poori_sabzi
Puri: poori puris
Chole bhature: chhole_bhature chole_bhatura chole_puri chhole_bhatura chole_kulche
Chole: chhole chana_masala
Dal bati: dal_baati daal_baati dal_bati_churma baati bati
Dal rice: dal_chawal daal_chawal dal_bhat dal_fry_rice
Biryani: biriyani briyani biriani biryanis
Pulao: pulav pulaw pilaf
Khichdi: khichadi khichri
Rajma rice: rajma_chawal
Thali: thaali thalis gujarati_thali punjabi_thali
Tiffin: tiffin_service dabba_service
Undhiyu: undhiyo undhyu undhiyun ઊંધિયું
Kebab: kabab seekh_kebab kababs
Tikka: paneer_tikka chicken_tikka
Paneer sabji: paneer_butter_masala shahi_paneer kadai_paneer palak_paneer matar_paneer paneer_sabzi
Chicken: murgi murga chiken
Omelette: omlet omelet amlet
Tea: chai chaa cha chay masala_chai masala_tea ચા चाय
Coffee: cofee cold_coffee kofi coffe
Juice: jus juices jyus fresh_juice sugarcane_juice sherdi_ras sherdi_no_ras ganne_ka_ras ganna_juice રસ જ્યુસ
Milkshake: shake milk_shake thick_shake thickshake shakes
Lassi: lasi lacchi
Buttermilk: chaas chhas chhaas chhash butter_milk mattha chas છાશ
Falooda: faluda
Soda: goti_soda masala_soda limbu_soda lemon_soda
Lemonade: nimbu_pani limbu_pani nimbu_paani shikanji nimbu_sharbat limbu_sharbat
Sharbat: sharbet sarbat sherbet
Cold drink: colddrink cold_drinks soft_drink cola pepsi coke thums_up sprite
Smoothie: smoothies
Paan: meetha_paan mitha_paan banarasi_paan `,
 sweets: `
Sweets: mithai sweet meethai mitai મીઠાઈ मिठाई
Jalebi: jalebis jalebee jilebi imarti
Ladoo: laddu ladu laddoo ladwa boondi_laddu motichur_laddu ladoos ladva લાડુ
Barfi: burfi barfee burfee
Kaju katli: katli katri katli_kaju kaju_katri kajukatli kaju_barfi kajukatri kaju_kathli
Peda: pera penda pedha pendo પેંડા
Gulab jamun: gulabjamun gulab_jambu gulabjambu gulab_jaman
Rasgulla: rosogulla rasagulla rasgola rasgula
Rasmalai: ras_malai
Halwa: halva halvo sheera shiro gajar_halwa gajar_ka_halwa
Mohanthal: mohan_thal
Mysore pak: mysorepak
Soan papdi: sonpapdi son_papdi sohan_papdi soanpapdi
Ghevar: ghewar
Ghughra: gujiya gujia ghughara
Shrikhand: srikhand shreekhand matho
Basundi: rabdi rabri rabadi
Kheer: khir doodhpak
Kulfi: kulfee malai_kulfi
Ice cream: icecream ice_crem aiskrim ice_candy ice_creame આઈસ્ક્રીમ
Ice gola: gola baraf_gola barf_gola chuski ગોલા
Cake: keik kek cakes birthday_cake keck
Pastry: pastries pestry
Cupcake: cup_cake muffin
Brownie: brownies
Doughnut: donut dough_nut
Chocolate: dairy_milk dairymilk cadbury choclate choklet chocolates choco choclet chocklate ચોકલેટ
Biscuit: biscuits biskit biscit cookies cookie nankhatai naankhatai બિસ્કીટ
Garlic bread:
Bread: bred breads
Toast: khari khari_biscuit rusk
Pav: pao laadi_pav pau laadi pav_bun
Candy: toffee candies lollipop
Chikki: chiki tal_chikki sing_chikki singdana_chikki ચીકી`,
 grocery: `
Rice: chawal chaval chokha chokkha basmati_rice kolam_rice basmati_chawal ચોખા चावल
Wheat: gehu gehun ghau gahu ઘઉં
Flour: atta aata aatta wheat_flour ghau_no_lot lott લોટ आटा
Maida: 
Besan: chana_lot chana_no_lot gram_flour
Rava: sooji suji semolina ravo
Poha: pauva pauwa powa pohe poa 
Dal: daal dhal toor_dal tuver_dal moong_dal chana_dal urad_dal masoor_dal arhar_dal tur_dal mung_dal pulses દાળ दाल
Moong: mung 
Chickpeas: chana chhole_chana kabuli_chana chanaa
Rajma: kidney_beans
Millet: bajra bajri jowar juvar ragi
Sugar: chini cheeni khand khaand ખાંડ चीनी
Jaggery: gud jagery ગોળ गुड़
Salt: namak meethu નમક
Pani puri masala: panipuri_masala
Spices: masala masalo garam_masala chaat_masala spice kitchen_king મસાલા
Turmeric: haldi haldar haridra turmaric હળદર
Cumin: jeera jiru zeera jira જીરું
Mustard seeds: rai
Pepper: mari kali_mirch kalimirch black_pepper
Cardamom: elaichi ilaychi elchi
Cinnamon: dalchini 
Clove: laung laving
Tamarind: imli amli
Dry fruits: dryfruit dry_fruit sukha_mewa mewa dryfruits suka_meva
Almonds: badam almond
Cashews: kaju cashew cashew_nut
Raisins: kishmish draksh_suki kismis
Pistachio: pista
Walnut: akhrot
Peanuts: singdana mungfali moongfali peanut groundnut shing khari_sing shingdana sing_bhujia
Makhana: fox_nut
Tea leaves: chai_patti chaipatti chai_ni_bhuki tea_powder chai_powder wagh_bakri
Milk: doodh dudh amul_milk દૂધ दूध
Curd: dahi yogurt yoghurt દહીં दही
Butter: makhan maska
Ghee: ghi desi_ghee 
Cheese: chees cheez
Paneer: panir pneer પનીર
Eggs: egg anda ande eda
Honey: shahad
Jam: 
Ketchup: ketchap tomato_ketchup tomato_sauce sauce_tomato
Chutney: chatni chutni chutneys
Pizza base: pizza_bread
Samosa sheets: samosa_patti
Pickle: achar aachar athanu athana achaar aathanu pickles અથાણું
Vinegar: sirka
Oil: tel
Groundnut oil: ground_nut_oil mungfali_ka_tel sing_tel singtel peanut_oil shingtel mungfali_tel
Sago: sabudana
Vermicelli: sevai seviyan`,
 fashion: `
Kurti: kurtis kurtees kurtie kurtiyan કુર્તી
Kurta: kurtas jhabbo
Kurta set: kurti_set kurti_pant_set kurta_pajama kurta_payjama kurta_pyjama
Saree: sari sadi saadi sarees saaree sharee sadee साड़ी સાડી
Dress: dresses gown gowns frock frocks one_piece
Dress material: dress_piece suit_piece
Salwar suit: salwar salwar_kameez punjabi_dress punjabi_suit
Lehenga: lehnga ghagra chaniya_choli choli_chaniya chania_choli chania chaniyacholi chaniya lahenga lengha
Saree fall: fall_pico fall_beading
Dupatta: dupata chunni odhani stole
Blouse: blouses blauz
Top: tops crop_top croptop
T-shirt: tshirt t_shirt tee_shirt tishirt tshirts tee t_shirts polo_tshirt ટીશર્ટ
Shirt cloth: shirt_piece shirting suiting pant_piece shirt_material
Shirt: shirts shart shurt
Jeans: jins jean jeens jeans_pant denim_jeans
Pants: pant trouser trousers palazzo formal_pant cargo_pant track_pant trackpant lower pajama payjama pyjama pajamas
Leggings: legging leggins jeggings
Shorts: short bermuda chaddi
Skirt: skirts
Jacket: jackets jaket
Sweater: sweaters swetar sweter pullover cardigan
Sweatshirt: hoodie hoodies sweat_shirt
Shawl: shal
Blazer: coat koti nehru_jacket
Nightwear: nighty nightie night_suit night_dress nightdress nightsuit nighti
Innerwear: bra panty vest banian ganji underwear brief boxer
Socks: sock moja moje
Cap: topi hat caps
Scarf: scarves muffler
Handkerchief: rumal hanky
Tie: neck_tie
Belt: belts patto
Sunglasses: goggles sun_glasses chashma specs`,
 footwear: `
Shoelaces: shoe_lace shoe_laces shoes_lace
Shoes: shoose shooj shoe joota juta joote boot boots bootu sneakers sneaker sport_shoes sports_shoes running_shoes loafer loafers canvas_shoes જૂતા बूट બૂટ
Chappal: slipper slippers chappals chapal champal flip_flop flip_flops sleeper hawai_chappal floaters ચંપલ चप्पल
Sandals: sandal sendal sandel saindal heels high_heels heel wedges
Mojari: jutti mojri mojdi juti`,
 bags: `
Bag: bags school_bag schoolbag backpack back_pack shoulder_bag travel_bag thela theli tote_bag laptop_bag college_bag trolley_bag બેગ
Handbag: pars purse purses hand_bag clutch sling_bag ladies_purse ladies_bag 
Wallet: wallets pakit batuva batua vallet
Suitcase: trolley luggage`,
 jewellery: `
Earrings: earring ear_ring jhumka jhumki butti buti jhumkas zumka zumkha bali kundal ear_rings
Necklace: necklaces neckles haar necklace_set 
Bangles: bangle bangdi bangadi chudi choodi chudiya kangan kada chudiyan બંગડી
Bracelet: bracelets breslet
Ring: rings anguthi angoothi vinti veeti finger_ring
Anklet: payal anklets jhanjar zanzar
Mangalsutra: mangal_sutra
Chain: chains neck_chain
Jewellery set: jewellery jewelry jewelry_set jewellary bridal_set kundan_set
Nose pin: nosepin nath
Hair clip: clutcher hair_clips hairclip hair_band hairband rubber_band`,
 electronics: `
Mobile phone: mobile phone mobiles smartphone smart_phone iphone phones cell_phone मोबाइल મોબાઈલ
Phone cover: mobile_phone_cover mobile_cover back_cover backcover phone_case mobile_case iphone_cover mobile_back_cover phone_back_cover mobile_kavar
Screen guard: temper_glass temper tempered_glass tempered screen_protector screenguard mobile_glass glass_guard
Phone holder: mobile_stand mobile_holder phone_stand
Charger: chargers charjar chargar mobile_charger fast_charger charging_adapter adapter
Data cable: usb_cable charging_cable cable data_kebal type_c_cable charger_cable
Earphones: iyarfon iyarfone earphone ear_phone ear_phones handsfree hands_free headset
Earbuds: earbud ear_buds airpods airpod buds tws airdopes
Headphones: headphone head_phone head_phones hedphone
Neckband: neck_band
Speaker: speakers spikar
Power bank: powerbank powar_bank
Smart watch: smartwatch smart_watches fitness_band
Watch: watches wrist_watch ghadi ghadiyal wristwatch ઘડિયાળ
Clock: wall_clock
Bulb: led_bulb bulbs led_light tube_light tubelight light lights lamp torch
Fan: fans pankho pankha table_fan ceiling_fan
Cooler: air_cooler
Iron: istri press_iron
Television: tv led_tv smart_tv
Laptop: laptops
Mouse: keyboard
Memory card: sd_card memori_card
Pen drive: pendrive
Battery: batteries batry 
Trimmer: trimar shaver
Hair dryer: hairdryer dryer
Sandwich maker: sandwich_toaster toaster
Mixer: mixer_grinder grinder mixar mixi
Remote: remot`,
 beauty: `
Soap: sabun sabu soaps saboo bath_soap nahavano_sabu સાબુ साबुन
Shampoo: shampu shempoo sampu shampoos
Conditioner: conditionar
Lipstick: lipstik lipsticks lip_stick
Lip balm: lipbalm
Kajal: eyeliner eye_liner surma kaajal
Nail polish: nailpolish nail_paint nailpaint
Mehndi: mehendi henna mehandi mehndi_cone mahendi મહેંદી
Face wash: facewash
Face pack: face_mask_pack
Face cream: fairness_cream cold_cream fair_and_lovely
Perfume: perfumes parfum deo deodorant attar itra body_spray
Hair oil: val_tel baal_tel baalo_ka_tel kesh_tel coconut_hair_oil hairoil
Hair colour: hair_color hair_dye
Foundation: makeup make_up compact makeup_kit
Sindoor: sindur
Bindi: chandlo chandla bindis`,
 home: `
Bedsheet: bed_sheet bed_sheets chadar chaddar bedcover bed_cover bedsheets
Pillow: takiya oshiku takiyo pillows cushion
Pillow cover: cushion_cover takiya_cover
Curtain: curtains parda padda padado
Blanket: kambal dhabda dhabdo razai rajai quilt godadu
Towel: towels tuval tauliya napkin napkins
Doormat: door_mat mat pagluchaniya carpet rug foot_mat
Gloves: glove hath_moja
Paper: papers
Tape: tapes selotape cello_tape
Comb: kanghi kangi dantiyo
Brush: brushes
Stove: gas_stove chulo chulha sagdi
Stool: stools
Bed: palang khatla
Mattress: gadla mattresses
Sofa: sofas sofa_set
Photo frame: photoframe frame frames
Key chain: keychain key_ring
Basket: tokri topli
Lock: tala talu
Thermos: flask
Sticker: stickers
Painting: paintings
Tablecloth: table_cover table_cloth
Bucket: balti baldi
Mug: mugs coffee_mug
Jar: jars barni dabbo container containers dabba barani glass_jar
Lunch box: lunchbox tiffin_box
Bottle: bottles water_bottle pani_ni_bottle botal botle બોટલ
Glass: glasses gilas water_glass glass_set
Rice cooker: electric_rice_cooker
Cooker ring: cooker_gasket gasket
Cooker: pressure_cooker kukar
Pan: non_stick_pan nonstick_pan frying_pan fry_pan tawa tavo tava nonstick_tawa non_stick kadai kadhai kadhaai
Utensils: utensil bartan vasan steel_bartan thali_set
Dinner set: crockery
Knife: chaku chappu knives chhari chapu
Spoon: chamach chammach chamchi chamcha spoons
Broom: jhadu zadu savarni saavarni jhaadu
Mop: pocha pota spin_mop
Umbrella: chhatri chatri chhata છત્રી
Candle: candles mombatti
Diya: diyas divo diva deepak divda matina_diva kodiya
Agarbatti: incense_sticks incense agarbati dhoop
Flower pot: kundu kunda planter gamla flowerpot
Pot: ghado ghada matka matlu matla mataka matlo માટલું
Flowers: phool ful flower garland gajra ful_har
Rose: gulab roses
Rakhi: rakhdi rakhis
Murti: moorti murtis idol idols
Toran: torans bandhanwar
Gulal: gulaal abir_gulal
Pooja thali: puja_thali pooja_thaali aarti_thali
Car cover: car_body_cover
Car wash: car_washing car_wash_service
Kite: patang kites પતંગ
Kite string: manjha manja manjo dori kite_dori patang_dori firki_dori
Firki: firkee firkii
Rangoli: 
Lantern:
Chair: khurshi kursi chairs
Table: tables
Mirror: aaina arisho
Detergent: washing_powder surf `,
 kids: `
Toys: toy khilona khilone ramakda ramakdu ramakada ramkada રમકડાં રમકડા खिलौना खिलौने
Toy car: gadi ramakda_gadi car remote_car rc_car toy_cars
Teddy bear: teddy tedi teddybear soft_toy soft_toys plush teddies
Doll: dolls gudiya dhingli barbie
Ball: balls dado football cricket_ball
Bat: cricket_bat
Balloon: balloons fugga fugo gubbare
Puzzle: puzzles
Carrom: carrom_board carom carom_board kerom
Bicycle: cycle cycles saikal
Diaper: diapers daipar
Notebook: note_book notebooks chopda chopdo nibandh
Pen: pens ball_pen gel_pen
Pencil: pencils
Books: book chopdi kitab`,
 health: `
Mask: masks face_mask n95
Sanitizer: sanitiser hand_sanitizer
Toothpaste: tooth_paste colgate
Toothbrush: tooth_brush
Vitamin: vitamins
Protein powder: whey_protein whey`,
};
