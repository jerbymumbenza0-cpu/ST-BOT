const fs = require("fs");
const path = require("path");

const characters = [
  {
    name: "国︱PEDRI ぐ條",
    power: 99,
    isJoker: true,
    basic: "Impact Dimensionnel du Joker 🌌⚡",
    ultimate: "Jugement du Joker • Colère Céleste 🃏☄️"
  },
  {
    name: "All For One (Prime / Rewind)",
    power: 96,
    basic: "Impulsion Cinétique + Rivet Stab 🖤⚡",
    ultimate: "Omni-Facteur • Vague Destructrice 💀💥"
  },
  {
    name: "All Might (Symbole de la Paix)",
    power: 95,
    basic: "Texas Smash 💪💨",
    ultimate: "United States of Smash 🌟💥"
  },
  {
    name: "Izuku Midoriya (Deku - 100% / Gearshift)",
    power: 95,
    basic: "Delaware Smash Air Force 💨👊",
    ultimate: "United States of Smash • Gearshift Overdrive 💥⚡"
  },
  {
    name: "Tomura Shigaraki (Éveillé / All For One)",
    power: 95,
    basic: "Désintégration Instantanée 🖐️💀",
    ultimate: "Cataclysme de Désintégration Totale 🌑🔥"
  },
  {
    name: "Katsuki Bakugo (Cluster / Éveillé)",
    power: 92,
    basic: "AP Shot • Explosion Précise 💥🔥",
    ultimate: "Howitzer Impact • Cluster ⚡💥"
  },
  {
    name: "Shoto Todoroki (Phosphor • Glace & Feu)",
    power: 91,
    basic: "Mur de Glace • Jet de Flammes ❄️🔥",
    ultimate: "Great Glacial Aegir • Flashfire Fist 🧊🔥"
  },
  {
    name: "Star and Stripe (Cathleen Bate)",
    power: 91,
    basic: "New Order • Frappe Renforcée ✨👊",
    ultimate: "New Order • Tiamat Missile Strike 🚀💥"
  },
  {
    name: "Gigantomachia",
    power: 90,
    basic: "Gigantification • Frappe Sismique 🏔️👊",
    ultimate: "Catastrophe Ambulante • Déferlante Colossale 🌋💥"
  },
  {
    name: "Endeavor (Enji Todoroki)",
    power: 89,
    basic: "Hell Spider 🔥🗡️",
    ultimate: "Prominence Burn ☀️🔥"
  },
  {
    name: "Dark Might",
    power: 89,
    basic: "Alchemy • Création d'Or & Métal ✨⚔️",
    ultimate: "Alchimie Suprême • Forteresse Dorée 👑💥"
  },
  {
    name: "Nine",
    power: 89,
    basic: "Weather Manipulation • Foudre & Tornade ⚡🌪️",
    ultimate: "Cataclysme Climatique • Tempête Céleste 🌩️☄️"
  },
  {
    name: "Dabi (Touya Todoroki - Phosphor)",
    power: 88,
    basic: "Flammes Bleues Infernales 🔥💙",
    ultimate: "Jet Burn • Danse des Flammes Bleues 💀🔥"
  },
  {
    name: "Hawks (Keigo Takami)",
    power: 88,
    basic: "Lames d'Ailes Féroces 🪶⚔️",
    ultimate: "Plume Ultrasonique • Tempête de Plumes 🕊️⚡"
  },
  {
    name: "Mirko (Rumi Usagiyama)",
    power: 88,
    basic: "Luna Ring • Frappe de Lapin 🐇🦵",
    ultimate: "Luna Fall • Impact Sismique de Lapin 🌙💥"
  },
  {
    name: "Mirio Togata (Lemillion)",
    power: 87,
    basic: "Perméation • Phantom Menace 👻👊",
    ultimate: "Triple Frappe Fantôme • Overdrive 💪✨"
  },
  {
    name: "Nana Shimura (7e Détentrice OFA)",
    power: 87,
    basic: "Float • Frappe Aérienne OFA ☁️👊",
    ultimate: "Smash Céleste • Héritage de la Paix 🌟💥"
  },
  {
    name: "Wolfram (Amplificateur d'Alter)",
    power: 87,
    basic: "Manipulation Métallique • Lames d'Acier ⚙️⚔️",
    ultimate: "Cube de Métal Colossal • Écrasement 🧊💥"
  },
  {
    name: "Lady Nagant (Kaina Tsutsumi)",
    power: 86,
    basic: "Rifle • Tir à Longue Portée 🎯🔫",
    ultimate: "Balle à Effet • Tir Perforant ☄️🎯"
  },
  {
    name: "Flect Turn",
    power: 86,
    basic: "Reflect • Renvoi d'Énergie 🛡️✨",
    ultimate: "Répulsion Absolue • Bouclier Miroir 🔮💥"
  },
  {
    name: "Overhaul (Kai Chisaki)",
    power: 86,
    basic: "Réorganisation • Pic de Pierre 🪨✋",
    ultimate: "Fusion & Déconstruction • Colosse d'Overhaul 💀🪨"
  },
      {
    name: "Eijiro Kirishima (Red Riot Unbreakable)",
    power: 85,
    basic: "Red Counter • Poing Durci 🪨👊",
    ultimate: "Red Riot Unbreakable • Impact Blindé 🛡️💥"
  },
  {
    name: "Fumikage Tokoyami (Dark Shadow)",
    power: 85,
    basic: "Dark Shadow • Griffes de l'Ombre 🐦‍⬛🌑",
    ultimate: "Ragnarok • Berserk Dark Shadow 🌑⚡"
  },
  {
    name: "Best Jeanist (Tsunagu Hakamata)",
    power: 85,
    basic: "Fiber Master • Ligature de Fibres 🧵🌀",
    ultimate: "Tempête de Fibres • Contrôle Absolu 🪡⚡"
  },
  {
    name: "Edgeshot (Shinya Kamihara)",
    power: 85,
    basic: "Foldabody • Lame Amincie 🗡️⚡",
    ultimate: "Thousand Sheet Fold • Frappe Filiforme ⚔️✨"
  },
  {
    name: "Re-Destro (Rikiya Yotsubashi)",
    power: 85,
    basic: "Stress • Décharge de Stress 💢⚡",
    ultimate: "100% Stress • Closter • Colosse de Stress 👹💥"
  },
  {
    name: "Muscular (Goto Imasuji)",
    power: 85,
    basic: "Muscle Augmentation • Frappe Musculaire 💪💥",
    ultimate: "100% Muscle • Écrasement Colossal 👹💥"
  },
  {
    name: "Thirteen (Treize)",
    power: 85,
    basic: "Black Hole • Vortex Aspirant 🕳️🌌",
    ultimate: "Singularité • Désintégration Totale 🌑💥"
  },
  {
    name: "Ryukyu (Ryuko Tatsuma)",
    power: 85,
    basic: "Dragon • Griffes Draconiques 🐉🔥",
    ultimate: "Forme de Dragon • Rugissement Céleste 🐉💥"
  },
  {
    name: "En (6e Détenteur OFA)",
    power: 85,
    basic: "Smokescreen • Frappe Furtive OFA 🌫️👊",
    ultimate: "Brouillard Aveuglant • Smash Éclair 💨💥"
  },
  {
    name: "Daigoro Banjo (5e Détenteur OFA)",
    power: 85,
    basic: "Blackwhip • Fouet Noir OFA 🖤⚡",
    ultimate: "Tempête de Fouets Noirs • Impact 🕸️💥"
  },
  {
    name: "Aizawa Shota (Eraser Head)",
    power: 84,
    basic: "Effacement d'Alter • Capture au Ruban 👁️🧣",
    ultimate: "Regard d'Effacement • Combinaison Sans Alter 🌑👊"
  },
  {
    name: "Nejire Hado (Nejire Chan)",
    power: 84,
    basic: "Onde d'Énergie Spirale 🌀💙",
    ultimate: "Nejire Flood • Torrent d'Ondes 🌊🌀"
  },
  {
    name: "Tamaki Amajiki (Suneater)",
    power: 84,
    basic: "Chimera Kraken • Tentacules Manifestés 🐙🌊",
    ultimate: "Plasma Canon • Manifestation Suprême ✨💥"
  },
  {
    name: "Gang Orca (Kugo Sakamata)",
    power: 84,
    basic: "Orcinus • Onde de Choc Ultrasonique 🌊🐋",
    ultimate: "Morsure d'Orque • Fracas Marin 🐋💥"
  },
  {
    name: "Fat Gum (Taishiro Toyomitsu)",
    power: 84,
    basic: "Absorption • Étreinte Graisseuse 🛡️🍖",
    ultimate: "Fat Absorption • Spear • Frappe Amincie 💪💥"
  },
  {
    name: "Geten",
    power: 84,
    basic: "Ice Manipulation • Lance de Glace ❄️🗡️",
    ultimate: "Avalanche Glacée • Tempête de Glace 🧊❄️"
  },
  {
    name: "Kurogiri",
    power: 84,
    basic: "Warp Gate • Téléportation Spatiale 🌌🌀",
    ultimate: "Portail Dimensionnel • Piège de Téléportation 🕳️🌌"
  },
  {
    name: "Inasa Yoarashi (Gale Force)",
    power: 84,
    basic: "Whirlwind • Rafale de Vent 🌪️💨",
    ultimate: "Tempête de Tornades • Cyclone Dévastateur 🌪️⚡"
  },
  {
    name: "Crust",
    power: 84,
    basic: "Shield • Bouclier de Fragments 🛡️✨",
    ultimate: "Pluie d'Éclats • Mur Protecteur Brisé 🛡️💥"
  },
  {
    name: "Sir Nighteye (Mirai Sasaki)",
    power: 84,
    basic: "Foresight • Sceau de Précision 👁️🎯",
    ultimate: "Vision Absolue • Contre-Attaque Parfaite 👁️⚡"
  },
  {
    name: "Chimera",
    power: 84,
    basic: "Chimera • Rugissement de Bête 🦁🔥",
    ultimate: "Furie Chimérique • Explosion Bestiale 🦁💥"
  },
  {
    name: "Kamui Woods (Shinji Nishiya)",
    power: 84,
    basic: "Arbor • Branches Entravantes 🌳🌿",
    ultimate: "Lacquered Chain Prison • Cage Sylvestre 🌲⚡"
  },
  {
    name: "Kendo Rappa",
    power: 84,
    basic: "Strongarm • Rafale de Poings Supersoniques 👊🔥",
    ultimate: "Fureur du Gladiateur • Déluge de Coups 🥊💥"
  },
  {
    name: "Tetsutetsu Tetsutetsu (Real Steel)",
    power: 84,
    basic: "Steel • Corps d'Acier 🔩👊",
    ultimate: "Unbreakable Steel • Impact d'Acier Pur 🔩💥"
  },
    {
    name: "Ochaco Uraraka (Uravity - Éveillée)",
    power: 83,
    basic: "Zero Gravity • Impact Flottant 🪐✋",
    ultimate: "Meteor Shower • Gravité Zéro Totale ☄️💫"
  },
  {
    name: "Tenya Iida (Ingenium)",
    power: 83,
    basic: "Recipro Burst • Coup de Pied Moteur 🦵⚡",
    ultimate: "Recipro Turbo • Frappe Supersonique 🏎️💥"
  },
  {
    name: "Himiko Toga (Éveillée)",
    power: 83,
    basic: "Métamorphose • Assaut au Couteau 🩸🔪",
    ultimate: "Transformation Multiple • Tempête d'Alters 🎭🩸"
  },
  {
    name: "Gran Torino",
    power: 83,
    basic: "Jet Kick • Rebond Cinétique 🦵💨",
    ultimate: "Précision Supersonique • Rafale de Jets ⚡👟"
  },
  {
    name: "Stain (Chizome Akaguro)",
    power: 83,
    basic: "Paralysie Sanguinaire • Lame Rapide 🩸🗡️",
    ultimate: "Jugement de l'Épée • Exécution Sans Pitié ⚔️🌑"
  },
  {
    name: "Twice (Jin Bubaigawara)",
    power: 83,
    basic: "Double • Clone d'Assaut 👥🗡️",
    ultimate: "Sad Man's Parade • Marée de Clones 🌊👥"
  },
  {
    name: "Mount Lady (Yu Takeyama)",
    power: 83,
    basic: "Gigantification • Écrasement Géant 🦶💥",
    ultimate: "Canyon Gale • Impact Titanesque 🌋💥"
  },
  {
    name: "Cementoss (Ken Ishiyama)",
    power: 83,
    basic: "Cement • Pilier de Béton 🧱⬆️",
    ultimate: "Forteresse de Béton • Écrasement Minéral 🏰💥"
  },
  {
    name: "Neito Monoma (Phantom Thief)",
    power: 83,
    basic: "Copy • Copie d'Alter 🎭✨",
    ultimate: "Multi-Copy • Combo d'Alters Volés 🎭⚡"
  },
  {
    name: "Itsuka Kendo (Battle Fist)",
    power: 83,
    basic: "Big Fist • Poing Géant 👊💥",
    ultimate: "Double Big Fist • Fracas Colossal 👊🔥"
  },
  {
    name: "Vlad King (Sekijiro Kan)",
    power: 83,
    basic: "Blood Control • Lance de Sang 🩸🗡️",
    ultimate: "Blood Prison • Tempête Sanguinaire 🩸💥"
  },
  {
    name: "Seiji Shishikura (Sisicross)",
    power: 83,
    basic: "Meatball • Modelage de Chair 🖐️🌀",
    ultimate: "Compression Organique • Piège Charnel 🔮💥"
  },
  {
    name: "Yoroi Musha",
    power: 83,
    basic: "Lame du Samouraï • Taille Éclair ⚔️💨",
    ultimate: "Frappe Ancestrale • Jugement du Sabre 🗡️⚡"
  },
  {
    name: "Denki Kaminari (Chargebolt)",
    power: 82,
    basic: "1,3 Million Volts • Décharge ⚡",
    ultimate: "Indiscriminate Shock • 10 Millions de Volts 🌩️💥"
  },
  {
    name: "Mina Ashido (Pinky - Alma)",
    power: 82,
    basic: "Jet d'Acide Corrosif 🧪💧",
    ultimate: "Acidman Alma • Pluie Acide Dévorante 🧪🔥"
  },
  {
    name: "Momo Yaoyorozu (Creati)",
    power: 82,
    basic: "Création • Canon / Lance Métallique ⚙️🛡️",
    ultimate: "Arsenal Créatif • Salve d'Artillerie 💣⚙️"
  },
  {
    name: "Present Mic (Hizashi Yamada)",
    power: 82,
    basic: "Voice • Cri Directionnel 🎙️🔊",
    ultimate: "Loudness Overload • Tempête Sonique 📢💥"
  },
  {
    name: "Midnight (Nemuri Kayama)",
    power: 82,
    basic: "Somnambulist • Nuage Somnifère 💜🌫️",
    ultimate: "Sommeil Profond • Brouillard Endormissant 💤💜"
  },
  {
    name: "Snipe",
    power: 82,
    basic: "Homing • Tir Ciblé 🎯🔫",
    ultimate: "Pluie de Balles Guidées • Précision Absolue 🎯💥"
  },
  {
    name: "Gentle Criminal & La Brava",
    power: 82,
    basic: "Elasticity • Rebond Élastique 🎩🌀",
    ultimate: "Love Boost • Gentle Overdrive 💖⚡"
  },
  {
    name: "Ibara Shiozaki (Vine)",
    power: 82,
    basic: "Vines • Liane de Ronces 🌿⚔️",
    ultimate: "Crucifixion • Étreinte de Ronces 🌿💥"
  },
  {
    name: "Juzo Honenuki (Mudman)",
    power: 82,
    basic: "Softening • Ramollissement de Sol 🟤🌊",
    ultimate: "Marécage Instantané • Piège de Boue 🟤💥"
  },
  {
    name: "Power Loader (Higari Maijima)",
    power: 82,
    basic: "Iron Claws • Creusement Express ⚙️⛏️",
    ultimate: "Séisme Souterrain • Chute de Blocs ⚙️💥"
  },
  {
    name: "Wash",
    power: 82,
    basic: "Clean • Jet de Bulles Purifiantes 🫧💧",
    ultimate: "Vague Savonneuse • Déluge de Bulles 🫧🌊"
  },
  {
    name: "Ending",
    power: 82,
    basic: "Jet • Propulsion à Réaction ✈️💨",
    ultimate: "Tourbillon de Jet • Charge Furieuse ✈️💥"
  },
  {
    name: "Hitoshi Shinso",
    power: 82,
    basic: "Lavage de Cerveau • Ruban de Capture 🧠🧣",
    ultimate: "Modulateur Vocal • Manipulation Totale 🎭⚡"
  },
  {
    name: "Pixie-Bob (Ryuko Tsuchikawa)",
    power: 82,
    basic: "Earth Flow • Golem de Terre 🗿🌍",
    ultimate: "Avalanche Tellurique • Horde de Golems 🏔️💥"
  },
  {
    name: "Tiger (Yawara Chatora)",
    power: 82,
    basic: "Pliabody • Poing Élastique 🐯👊",
    ultimate: "Frappe Souple • Enchaînement Félin 🐾💥"
  },
  {
    name: "Mr. Compress (Atsuhiro Sako)",
    power: 81,
    basic: "Compression • Lancer de Bille 🔮✋",
    ultimate: "Magic Trick • Décompression Explosive 🎩💥"
  },
  {
    name: "Mezo Shoji (Tentacole)",
    power: 81,
    basic: "Dupli-Bras • Rafale Multi-Poings 🖐️👊",
    ultimate: "Octo-Frappe • Assaut de Tentacules 🐙💥"
  },
  {
    name: "Ectoplasm",
    power: 81,
    basic: "Clone • Projection d'Ectoplasme <!-- ghost --> 👻💨",
    ultimate: "Armée d'Ectoplasme • Encerclement 👻💥"
  },
  {
    name: "Curieux (Chitose Kizuki)",
    power: 81,
    basic: "Landmine • Piège Explosif 💣💥",
    ultimate: "Champ de Mines • Détonation Chaotique 💣🔥"
  },
  {
    name: "Moonfish",
    power: 81,
    basic: "Tooth • Lames Dentaires 🦷⚔️",
    ultimate: "Dévoration Tranchante • Frénésie de Lames 🦷💥"
  },
  {
    name: "Kinoko Komori (Shemage)",
    power: 81,
    basic: "Mushroom • Spores Fongiques 🍄🌫️",
    ultimate: "Forêt de Champignons • Asphyxie Fongique 🍄☠️"
  },
  {
    name: "Hound Dog (Ryo Inui)",
    power: 81,
    basic: "Dog • Morsure & Pistage 🐕💨",
    ultimate: "Crocs de Limier • Charge Bestiale 🐕💥"
  },
  {
    name: "Magne (Kenji Hikiishi)",
    power: 81,
    basic: "Magnetism • Attraction Magnétique 🧲⚡",
    ultimate: "Collision Magnétique • Frappe de Pilier 🧲💥"
  },
  {
    name: "Skeptic (Tomoyasu Chikazoku)",
    power: 81,
    basic: "Anthropomorph • Pantins de Combat 🎎⚔️",
    ultimate: "Armée de Pantins • Submersion 🎎💥"
  },
  {
    name: "Trumpet (Koku Hanabata)",
    power: 81,
    basic: "Incite • Onde de Galvanisation 📯🔊",
    ultimate: "Ferveur Absolue • Assaut de la Foule 📯💥"
  },
  {
    name: "Kyoka Jiro (Earphone Jack)",
    power: 80,
    basic: "Heartbeat Distortion • Onde Sonique 🎧🔊",
    ultimate: "Heartbeat Surround • Séisme Acoustique 🎸💥"
  },
  {
    name: "Hanta Sero (Cellophane)",
    power: 80,
    basic: "Ruban Adhésif • Projection Rapide 🎗️🌀",
    ultimate: "Filet de Capture • Projection à Haute Vitesse 🕸️💨"
  },
  {
    name: "Tsuyu Asui (Froppy)",
    power: 80,
    basic: "Langue Amphibie • Frappe Aquatique 🐸💧",
    ultimate: "Camouflage & Assaut Amphibie 🐸⚡"
  },
  {
    name: "Yuga Aoyama (Can't Stop Twinkling)",
    power: 80,
    basic: "Navel Laser • Rayon Lumineux ✨🌟",
    ultimate: "Supernova Laser • Faisceau Continu 🌟💥"
  },
  {
    name: "Mashirao Ojiro (Tailman)",
    power: 80,
    basic: "Coup de Queue Martial 🥋🌀",
    ultimate: "Queue Tournoyante • Cyclone Martial 🌪️🥋"
  },
  {
    name: "Koji Koda (Anivoice)",
    power: 80,
    basic: "Anivoice • Assaut Animal 🐦🐾",
    ultimate: "Meute Déchaînée • Ruée Sauvage 🐺💥"
  },
  {
    name: "Rikido Sato (Sugar Rush)",
    power: 80,
    basic: "Sugar Rush • Direct Sucré 🍬👊",
    ultimate: "Overdose de Sucre • Frappe Colérique 🍭💥"
  },
  {
    name: "Toru Hagakure (Invisible Girl)",
    power: 80,
    basic: "Invisibilité • Coup Furtif 👻✨",
    ultimate: "Réfraction Lumineuse • Flash Aveuglant 💡✨"
  },
  {
    name: "Minoru Mineta (Grape Juice)",
    power: 80,
    basic: "Grape Rush • Salve de Sphères 🍇🔮",
    ultimate: "Piège Collant • Explosion de Raisins 🍇💥"
  },
  {
    name: "Spinner (Shuichi Iguchi)",
    power: 80,
    basic: "Gecko • Épée Multi-Lames 🦎⚔️",
    ultimate: "Double Alter • Furie Reptilienne 🐉⚡"
  },
  {
    name: "Sludge Villain",
    power: 80,
    basic: "Enveloppement de Boue 🟢🌊",
    ultimate: "Marée de Boue Toxique 🟢☠️"
  },
  {
    name: "Mustard",
    power: 80,
    basic: "Gas • Nuage Toxique ☠️🌫️",
    ultimate: "Brouillard Suffocant • Asphyxie Totale ☠️💨"
  },
  {
    name: "Rody Soul",
    power: 80,
    basic: "Pino • Assaut Aérien Rapide 🐦💨",
    ultimate: "Pino Overdrive • Frappe Aérienne 🐦⚡"
  },
  {
    name: "Mei Hatsume",
    power: 80,
    basic: "Zoom • Bébé Gadget Explosif 🔧💥",
    ultimate: "Armure Propulsée • Pluie d'Inventions 🚀⚙️"
  },
  {
    name: "Camie Utsushimi (Illus-o-Camie)",
    power: 80,
    basic: "Glamour • Brume d'Illusion 🌸🌫️",
    ultimate: "Mirage Total • Frappe Fantôme ✨🎭"
  },
  {
    name: "Shihai Kuroiro (Vantablack)",
    power: 80,
    basic: "Black • Fusion dans les Ombres 🖤🌑",
    ultimate: "Embuscade Ténébreuse • Frappe Obscure 🌑⚔️"
  },
  {
    name: "Setsuna Tokage (Lizardy)",
    power: 80,
    basic: "Lizard Tail Splitter • Assaut Fragmenté 🦎💨",
    ultimate: "Nuée Fragmentée • Tourbillon de Morceaux 🦎💥"
  },
  {
    name: "Pony Tsunotori (Rocketti)",
    power: 80,
    basic: "Horn Cannon • Tir de Cornes 🦄🚀",
    ultimate: "Barrage de Cornes • Assaut Guidé 🦄💥"
  },
  {
    name: "Yo Shindo (Grand)",
    power: 80,
    basic: "Vibrate • Onde Sismique 📳🌍",
    ultimate: "Séisme Majeur • Fracture du Sol 🌋💥"
  },
  {
    name: "Mandalay (Shino Sosaki)",
    power: 80,
    basic: "Telepath • Perturbation Mentale 🐱💫",
    ultimate: "Choc Psychique • Enchaînement Félin 🐾💥"
  },
  {
    name: "Ragdoll (Tomoko Shiretoko)",
    power: 80,
    basic: "Search • Analyse des Points Faibles 🔍✨",
    ultimate: "Ciblage Absolu • Frappe Critique 🎯💥"
  },
  {
    name: "Ms. Joke (Emi Fukukado)",
    power: 80,
    basic: "Outburst • Fou Rire Paralysant 😂💫",
    ultimate: "Hilarité Incontrôlable • Coup Précis 🤣💥"
  }
];
    const damageSystem = {
  basic: { min: 8, max: 15, staminaCost: 0 },
  special: { min: 15, max: 25, staminaCost: 20 },
  ultimate: { min: 30, max: 45, staminaCost: 75, failChance: 0.3 },
  charge: { staminaGain: 25 }
};

const GAME_TIMEOUT_MS = 15 * 60 * 1000;
const gameState = {};

function clearGame(threadID) {
  if (gameState[threadID]?.timer) {
    clearTimeout(gameState[threadID].timer);
  }
  delete gameState[threadID];
}

function touchGameTimer(threadID) {
  if (!gameState[threadID]) return;
  if (gameState[threadID].timer) {
    clearTimeout(gameState[threadID].timer);
  }
  gameState[threadID].timer = setTimeout(() => {
    delete gameState[threadID];
  }, GAME_TIMEOUT_MS);
}

function getHealthColor(hp) {
  if (hp >= 85) return "💚";
  if (hp >= 55) return "💛";
  if (hp >= 25) return "🧡";
  if (hp > 0) return "❤️";
  return "💔";
}

function randomBetween(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function formatCharacterEntry(char, index) {
  const jokerTag = char.isJoker ? " • 🃏 JOKER" : "";
  return `${index + 1}. ${char.name} (${char.power}★${jokerTag})`;
}

async function safeGetUserName(api, uid, fallback) {
  try {
    if (!api || typeof api.getUserInfo !== "function") return fallback;
    const info = await Promise.race([
      api.getUserInfo(uid),
      new Promise((resolve) => setTimeout(() => resolve(null), 2000))
    ]);
    const name = info?.[uid]?.name;
    return typeof name === "string" && name.trim().length > 0 ? name.trim() : fallback;
  } catch (_) {
    return fallback;
  }
}

async function getBannerAttachment(bannerURL) {
  if (bannerURL && /^https?:\/\//i.test(bannerURL) && global.utils?.getStreamFromURL) {
    try {
      const stream = await Promise.race([
        global.utils.getStreamFromURL(bannerURL),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 4000))
      ]);
      if (stream) return stream;
    } catch (_) {}
  }

  const localBannerPath = path.join(__dirname, "assets", "deku-vs-bakugo.jpg");
  if (fs.existsSync(localBannerPath)) {
    return fs.createReadStream(localBannerPath);
  }

  return undefined;
      }
        module.exports = {
  config: {
    name: "mha",
    aliases: ["mha-battle", "bnha"],
    version: "5.3",
    author: "国︱PEDRI ぐ條",
    role: 0,
    category: "game",
    shortDescription: "Jeu de combat MHA multijoueur rapide",
    longDescription: "Simule un combat entre deux joueurs dans l'univers MHA",
    guide: { en: "{p}mha" }
  },

  onStart: async function ({ message, event }) {
    try {
      const threadID = String(event?.threadID || "");
      if (!threadID) return;

      if (gameState[threadID]) {
        return message.reply("⛔ 𝖴𝗇𝖾 𝗉𝖺𝗋𝗍𝗂𝖾 𝖾𝗌𝗍 𝖽𝖾́𝗃𝖺̀ 𝖾𝗇 𝖼𝗈𝗎𝗋𝗌 𝖽𝖺𝗇𝗌 𝖼𝖾 𝗀𝗋𝗈𝗎𝗉𝖾. 𝖳𝖺𝗉𝖾𝗓 'fin' 𝗉𝗈𝗎𝗋 𝗅𝖺 𝗍𝖾𝗋𝗆𝗂逃.");
      }

      gameState[threadID] = {
        step: "waiting_start",
        players: {},
        playerNames: {},
        turn: null,
        p1Character: null,
        p2Character: null,
        p1HP: 100,
        p2HP: 100,
        p1Stamina: 100,
        p2Stamina: 100,
        staminaRegen: 5,
        defending: null,
        lastAction: null,
        lastPlayer: null,
        timer: null
      };
      touchGameTimer(threadID);

      const mhaBannerURL = "";
      const welcomeAttachment = await getBannerAttachment(mhaBannerURL);

      const payload = {
        body: `🎮 𝗠𝗛𝗔\n━━━━━━━━━━━━━━\n𝗘𝗻𝘃𝗼𝘆𝗲𝘇 "start" 𝗽𝗼𝘂𝗿 𝗰𝗼𝗺𝗺𝗲𝗻𝗰𝗲𝗿`
      };
      if (welcomeAttachment) {
        payload.attachment = welcomeAttachment;
      }

      return message.reply(payload);
    } catch (_) {
      return;
    }
  },

  onChat: async function ({ event, message, api }) {
    try {
      const threadID = String(event?.threadID || "");
      const userID = String(event?.senderID || "");
      const body = typeof event?.body === "string" ? event.body.trim().toLowerCase() : "";

      if (!threadID || !userID || !body) return;
      const state = gameState[threadID];
      if (!state) return;

      touchGameTimer(threadID);

      if (body === "fin" || body === "quit") {
        clearGame(threadID);
        return message.reply("👋 𝖫𝖺 𝗉𝖺𝗋𝗍𝗂𝖾 𝖺 𝖾́𝗍𝖾́ 𝖺𝗇𝗇𝗎𝗅𝖾́𝖾. 𝖤𝗇𝗏𝗈𝗒𝖾𝗓 'start' 𝗉𝗈𝗎𝗋 𝗋𝖾𝖼𝗈𝗆𝗆𝖾𝗇𝖼𝖾𝗋.");
      }

      if (
        state.step !== "waiting_start" &&
        state.step !== "choose_p1" &&
        state.step !== "choose_p2" &&
        userID !== state.players.p1 &&
        userID !== state.players.p2
      ) {
        return;
      }

      if (state.step === "waiting_start" && body === "start") {
        state.step = "choose_p1";
        state.players.p1 = userID;
        state.playerNames.p1 = await safeGetUserName(api, userID, "Joueur 1");
        return message.reply("🦸 𝗝𝗼𝘂𝗲𝘂𝗿 𝟭\n𝗧𝗮𝗽𝗲𝘇 'p1' 𝗽𝗼𝘂𝗿 𝘀𝗲́𝗹𝗲𝗰𝘁𝗶𝗼𝗻𝗻𝗲𝗿 𝘃𝗼𝘁𝗿𝗲 𝗽𝗲𝗿𝘀𝗼𝗻𝗻𝗮𝗴𝗲");
      }

      if (state.step === "choose_p1" && body === "p1") {
        if (userID !== state.players.p1) return;
        state.step = "choose_p2";
        return message.reply("🦹 𝗝𝗼𝘂𝗲𝘂𝗿 𝟮\n𝗧𝗮𝗽𝗲𝘇 'p2' 𝗽𝗼𝘂𝗿 𝘃𝗼𝘂𝘀 𝗶𝗻𝘀𝗰𝗿𝗶𝗿𝗲");
      }

      if (state.step === "choose_p2" && body === "p2") {
        if (userID === state.players.p1) {
          return message.reply("❌ 𝖵𝗈𝗎𝗌 𝗇𝖾 𝗉𝗈𝗎𝗏𝖾𝗓 𝗉𝖺𝗌 𝖾̂𝗍𝗋𝖾 𝗅𝖾𝗌 𝖽𝖾𝗎𝗑 𝗃𝗈𝗎𝖾𝗎𝗋𝗌 !");
        }

        state.players.p2 = userID;
        state.playerNames.p2 = await safeGetUserName(api, userID, "Joueur 2");
        if (!state.playerNames.p1) {
          state.playerNames.p1 = await safeGetUserName(api, state.players.p1, "Joueur 1");
        }
        state.step = "choose_characters_p1";

        const p1Name = state.playerNames.p1;
        const characterList =
          "🎭 𝗖𝗛𝗢𝗜𝗦𝗜𝗦𝗦𝗘𝗭 𝗩𝗢𝗧𝗥𝗘 𝗣𝗘𝗥𝗦𝗢𝗡𝗡𝗔𝗚𝗘 • 𝗠𝗛𝗔\n━━━━━━━━━━━━━━\n" +
          characters.map((char, i) => formatCharacterEntry(char, i)).join("\n");

        return message.reply({
          body: `${characterList}\n\n@${p1Name} 𝗝𝗼𝘂𝗲𝘂𝗿 𝟭, 𝗿𝗲́𝗽𝗼𝗻𝗱𝗲𝘇 𝗮𝘃𝗲𝗰 𝗹𝗲 𝗻𝘂𝗺𝗲́𝗿𝗼 𝗱𝘂 𝗽𝗲𝗿𝘀𝗼𝗻𝗻𝗮𝗴𝗲`,
          mentions: [{ tag: `@${p1Name}`, id: state.players.p1 }]
        });
                                    }
                                    if (state.step.startsWith("choose_characters")) {
        if (!/^\d+$/.test(body)) return;
        const index = parseInt(body, 10) - 1;

        if (isNaN(index) || index < 0 || index >= characters.length) {
          return message.reply("❌ 𝖭𝗎𝗆𝖾́𝗋𝗈 𝗂𝗇𝗏𝖺𝗅𝗂𝖽𝖾. 𝖱𝖾́𝖾𝗌𝗌𝖺𝗒𝖾𝗓.");
        }

        if (state.step === "choose_characters_p1" && userID === state.players.p1) {
          state.p1Character = characters[index];
          state.step = "choose_characters_p2";
          const p2Name = state.playerNames.p2 || "Joueur 2";
          const jokerBadge = state.p1Character.isJoker ? " 🃏" : "";

          return message.reply({
            body: `✅ 𝗝𝗼𝘂𝗲𝘂𝗿 𝟭: ${state.p1Character.name}${jokerBadge}\n\n@${p2Name} 𝗝𝗼𝘂𝗲𝘂𝗿 𝟮, 𝗰𝗵𝗼𝗶𝘀𝗶𝘀𝘀𝗲𝘇 𝘃𝗼𝘁𝗿𝗲 𝗽𝗲𝗿𝘀𝗼𝗻𝗻𝗮𝗴𝗲`,
            mentions: [{ tag: `@${p2Name}`, id: state.players.p2 }]
          });
        }

        if (state.step === "choose_characters_p2" && userID === state.players.p2) {
          state.p2Character = characters[index];
          state.turn = "p1";
          state.step = "battle";

          const p1Name = state.playerNames.p1 || "Joueur 1";
          const p2Name = state.playerNames.p2 || "Joueur 2";

          const battleStartMsg =
            `⚔️ 𝗖𝗢𝗠𝗕𝗔𝗧 𝗗𝗘𝗕𝗨𝗧 • 𝗠𝗛𝗔\n━━━━━━━━━━━━━━\n` +
            `✦ ${state.p1Character.name} (${p1Name}) 𝗩𝗦 ${state.p2Character.name} (${p2Name})\n\n` +
            `𝗖𝗼𝗺𝗺𝗮𝗻𝗱𝗲𝘀 𝗱𝗶𝘀𝗽𝗼𝗻𝗶𝗯𝗹𝗲𝘀:\n` +
            `» 𝗮 - 𝗔𝘁𝘁𝗮𝗾𝘂𝗲 𝗯𝗮𝘀𝗶𝗾𝘂𝗲 (${damageSystem.basic.min}-${damageSystem.basic.max}%)\n` +
            `» 𝗯 - 𝗖𝗼𝘂𝗽 𝗦𝗽𝗲́𝗰𝗶𝗮𝗹 / 𝗔𝗹𝘁𝗲𝗿 (-${damageSystem.special.staminaCost} énergie)\n` +
            `» 𝘅 - 𝗧𝗲𝗰𝗵𝗻𝗶𝗾𝘂𝗲 𝗨𝗹𝘁𝗶𝗺𝗲 (-${damageSystem.ultimate.staminaCost} énergie)\n` +
            `» 𝗰 - 𝗥𝗲𝗰𝗵𝗮𝗿𝗴𝗲𝗿 𝗹'𝗲́𝗻𝗲𝗿𝗴𝗶𝗲 (+${damageSystem.charge.staminaGain}%)\n` +
            `» 𝗱 - 𝗗𝗲́𝗳𝗲𝗻𝘀𝗲 (𝗿𝗲́𝗱𝘂𝗶𝘁 𝗹𝗲𝘀 𝗱𝗲́𝗴𝗮̂𝘁𝘀)\n\n` +
            `@${p1Name} 𝗝𝗼𝘂𝗲𝘂𝗿 𝟭, 𝗰'𝗲𝘀𝘁 𝗮̀ 𝘁𝗼𝗶 𝗱𝗲 𝗷𝗼𝘂𝗲𝗿 !`;

          return message.reply({
            body: battleStartMsg,
            mentions: [{ tag: `@${p1Name}`, id: state.players.p1 }]
          });
        }
        return;
      }

      if (state.step === "battle") {
        if (!state.p1Character || !state.p2Character) {
          clearGame(threadID);
          return message.reply("❌ 𝖤𝗋𝗋𝖾𝗎𝗋 𝖽𝖾 𝗌𝖾𝗌𝗌𝗂𝗈𝗇. 𝖳𝖺𝗉𝖾𝗓 'start' 𝗉𝗈𝗎𝗋 𝗋𝖾𝗅𝖺𝗇𝖼𝖾𝗋 𝗠𝗛𝗔.");
        }

        const currentPlayer = state.turn === "p1" ? state.players.p1 : state.players.p2;
        if (userID !== currentPlayer) return;

        if (body === "c" && state.lastAction === "c" && state.lastPlayer === userID) {
          return message.reply("❌ 𝖵𝗈𝗎𝗌 𝗇𝖾 𝗉𝗈𝗎𝗏𝖾𝗓 𝗉𝖺𝗌 𝗋𝖾𝖼𝗁𝖺𝗋𝗀𝖾𝗋 𝗏𝗈𝗍𝗋𝖾 𝖾́𝗇𝖾𝗋𝗀𝗂𝖾 𝖽𝖾𝗎𝗑 𝖿𝗈𝗂ˢ 𝗅'𝗎𝗇𝖾 𝖺𝗉𝗋𝖾̀𝗌 𝗅'𝖺𝗎𝗍𝗋𝖾 !");
        }

        const attacker = state.turn === "p1" ? state.p1Character : state.p2Character;
        const defender = state.turn === "p1" ? state.p2Character : state.p1Character;
        const hpKey = state.turn === "p1" ? "p2HP" : "p1HP";
        const staminaKey = state.turn === "p1" ? "p1Stamina" : "p2Stamina";

        let damage = 0;
        let tech = "𝖠𝗍𝗍𝖺𝗊𝗎𝖾 𝖻𝖺𝗌𝗂𝗊𝗎𝖾";
        let effect = "👊";
        let staminaUsed = 0;
        let missed = false;
        let missReason = "";
        let chargeMessage = "";

        switch (body) {
          case "a":
            damage = randomBetween(damageSystem.basic.min, damageSystem.basic.max);
            if (attacker.isJoker) damage += 5;
            tech = attacker.isJoker ? "𝖥𝗋𝖺𝗉𝗉𝖾 𝖩𝗈𝗄𝖾𝗋 𝖽𝖾 𝖯𝖾𝖽𝗋𝗂" : "𝖠𝗍𝗍𝖺𝗊𝗎𝖾 𝖻𝖺𝗌𝗂𝗊𝗎𝖾";
            effect = attacker.isJoker ? "🃏" : "👊";
            break;

          case "b":
            if (state[staminaKey] < damageSystem.special.staminaCost) {
              missed = true;
              missReason = "Énergie insuffisante";
              tech = attacker.basic;
            } else {
              damage = randomBetween(damageSystem.special.min, damageSystem.special.max);
              if (attacker.isJoker) damage += 8;
              staminaUsed = damageSystem.special.staminaCost;
              tech = attacker.basic;
              effect = attacker.basic.split(" ").pop() || "⚡";
            }
            break;

          case "x":
            if (state[staminaKey] < damageSystem.ultimate.staminaCost) {
              missed = true;
              missReason = "Énergie insuffisante";
              tech = attacker.ultimate;
            } else {
              staminaUsed = damageSystem.ultimate.staminaCost;
              if (Math.random() < damageSystem.ultimate.failChance) {
                missed = true;
                missReason = "Technique ratée";
                tech = `${attacker.ultimate} (échoué)`;
                effect = "❌";
              } else {
                damage = randomBetween(damageSystem.ultimate.min, damageSystem.ultimate.max);
                if (attacker.isJoker) damage += 12;
                tech = attacker.ultimate;
                effect = attacker.ultimate.split(" ").pop() || "💥";
              }
            }
            break;

          case "c": {
            const gain = attacker.isJoker ? damageSystem.charge.staminaGain + 10 : damageSystem.charge.staminaGain;
            state[staminaKey] = Math.min(100, Math.max(0, state[staminaKey] + gain));
            chargeMessage = `🔋 ${attacker.name} recharge +${gain}% d'énergie !`;
            state.lastAction = "c";
            state.lastPlayer = userID;
            return sendBattleMessage();
          }

          case "d": {
            state.defending = state.turn;
            state.lastAction = "d";
            state.lastPlayer = userID;
            state.turn = state.turn === "p1" ? "p2" : "p1";
            const nextTurnKey = state.turn;
            const nextPlayerID = nextTurnKey === "p1" ? state.players.p1 : state.players.p2;
            const nextPlayerName = state.playerNames[nextTurnKey] || "Joueur";
            return message.reply({
              body: `🛡️ ${attacker.name} 𝗌𝖾 𝗆𝖾𝗍 𝖾𝗇 𝗉𝗈𝗌𝗂𝗍𝗂𝗈𝗇 𝖽𝖾́𝖿𝖾𝗇𝗌𝗂𝗏𝖾 !\n@${nextPlayerName} 𝗝𝗈𝗎𝖾𝗎𝗿 ${nextTurnKey === "p1" ? "1" : "2"}, 𝗰'𝖾𝗌𝗍 𝖺̀ 𝗍𝗈𝗂 𝗃𝗈𝗎𝖾𝗋 !`,
              mentions: [{ tag: `@${nextPlayerName}`, id: nextPlayerID }]
            });
          }

          default:
            return message.reply("❌ 𝖢𝗈𝗆𝗆𝖺𝗇𝖽𝖾 𝗂𝗇𝗏𝖺𝗅𝗂𝖽𝖾\n» 𝗮 - 𝖠𝗍𝗍𝖺𝗊𝗎𝖾\n» 𝗯 - 𝗦𝗽𝗲́𝗰𝗶𝗮𝗹\n» 𝘅 - 𝖴𝗅𝗍𝗂𝗆𝖾\n» 𝗰 - 𝗥𝗲𝗰𝗵𝗮𝗿𝗴𝗲𝗿\n» 𝗱 - 𝗗𝖾́𝖿𝖾𝗇𝗌𝖾");
        }

        if (!missed) {
          if (state.defending && state.defending !== state.turn) {
            damage = Math.floor(damage * 0.6);
            tech += " (défendu)";
            state.defending = null;
          }

          state[staminaKey] = Math.max(0, Math.min(100, state[staminaKey] - staminaUsed));
          state[hpKey] = Math.max(0, Math.min(100, state[hpKey] - damage));
        }

        state.lastAction = body;
        state.lastPlayer = userID;

        if (state.turn === "p1") {
          state.p1Stamina = Math.min(100, Math.max(0, state.p1Stamina + state.staminaRegen));
        } else {
          state.p2Stamina = Math.min(100, Math.max(0, state.p2Stamina + state.staminaRegen));
        }

        function sendBattleMessage() {
          let msg = "";

          if (body !== "c" && !missed) {
            msg += `⚡ ${attacker.name} utilise ${tech} ${effect}\n`;
            msg += `💥 inflige ${damage}% de dégâts à ${defender.name} !\n\n`;
          } else if (missed) {
            msg += `⚡ ${attacker.name} tente ${tech}...\n`;
            msg += `❌ Échoué ! (${missReason})\n\n`;
          }

          msg += `━━━━━━━━━━━━━━\n`;
          msg += `${getHealthColor(state.p1HP)}|${state.p1Character.name}: HP ${state.p1HP}%\n`;
          msg += `⚡| Énergie ${state.p1Stamina}%\n`;
          msg += `━━━━━━━━━━━━━━\n`;
          msg += `${getHealthColor(state.p2HP)}|${state.p2Character.name}: HP ${state.p2HP}%\n`;
          msg += `⚡| Énergie ${state.p2Stamina}%\n`;
          msg += `━━━━━━━━━━━━━━\n`;

          if (chargeMessage) msg += `${chargeMessage}\n`;

          if (state.p1HP <= 0 || state.p2HP <= 0) {
            const p1Won = state.p1HP > 0 && state.p2HP <= 0;
            const winnerChar = p1Won ? state.p1Character.name : state.p2Character.name;
            const winnerName = p1Won
              ? (state.playerNames.p1 || "Joueur 1")
              : (state.playerNames.p2 || "Joueur 2");
            msg += `🏆 𝗩𝗜𝗖𝗧𝗢𝗜𝗥𝗘 𝗗𝗘 ${winnerChar} (${winnerName}) !\n`;
            msg += `𝗙𝗶𝗻 𝗱𝘂 𝗰𝗼𝗺𝗯𝗮𝘁. 𝖳𝖺𝗉𝖾𝗓 'start' 𝗉𝗈𝗎𝗋 𝗋𝖾𝖼𝗈𝗆𝗆𝖾𝗇𝖼𝖾𝗋.`;
            clearGame(threadID);
            return message.reply({ body: msg });
          }

          if (body !== "c") {
            state.turn = state.turn === "p1" ? "p2" : "p1";
          }

          const nextPlayer = state.turn === "p1" ? state.players.p1 : state.players.p2;
          const nextName = state.playerNames[state.turn] || (state.turn === "p1" ? "Joueur 1" : "Joueur 2");
          msg += `@${nextName} 𝗝𝗈𝗎𝖾𝗎𝗿 ${state.turn === "p1" ? "1" : "2"}, 𝗰'𝖾𝗌𝗍 𝖺̀ 𝗍𝗈𝗂 𝗃𝗈𝗎𝖾𝗋 !`;

          return message.reply({
            body: msg,
            mentions: [{ tag: `@${nextName}`, id: nextPlayer }]
          });
        }

        return sendBattleMessage();
      }
    } catch (_) {
      return;
    }
  }
};
        
