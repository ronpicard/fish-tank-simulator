export interface Species {
  name: string
  latin: string
  /** Body size in the scene, cruising speed in world units per second. */
  size: number
  speed: number
  /** Preferred height above the sand as a fraction of the water, and how far it strays. */
  level: number
  range: number
  /** 0 keeps its distance, 1 comes straight over. */
  boldness: number
  /** Keeps a group of this many when the tank is full. */
  group?: number
  /** Most active after dark. */
  nocturnal?: boolean
  zone: string
  length: string
  eats: string
  fact: string
}

export const SPECIES: readonly Species[] = [
  { name: 'Clownfish', latin: 'Amphiprion ocellaris', size: 0.17, speed: 0.075, level: 0.46, range: 0.16, boldness: 0.85,
    zone: 'Middle water, near the anemones', length: 'About 9 cm', eats: 'Plankton and algae',
    fact: 'Every clownfish starts life male. When the leading female of a group dies, her mate changes sex and takes over.' },
  { name: 'Banggai cardinalfish', latin: 'Pterapogon kauderni', size: 0.21, speed: 0.040, level: 0.62, range: 0.10, boldness: 0.35, group: 3,
    zone: 'Upper middle water', length: 'About 8 cm', eats: 'Small crustaceans and plankton',
    fact: 'The male carries the eggs, and then the young, in his mouth for about a month. He does not eat until they leave.' },
  { name: 'Royal gramma', latin: 'Gramma loreto', size: 0.16, speed: 0.075, level: 0.41, range: 0.14, boldness: 0.4,
    zone: 'Lower middle water, by ledges', length: 'About 8 cm', eats: 'Plankton and parasites',
    fact: 'It keeps its belly towards the nearest rock, so under a ledge it swims upside down.' },
  { name: 'Firefish', latin: 'Nemateleotris magnifica', size: 0.17, speed: 0.060, level: 0.34, range: 0.12, boldness: 0.15,
    zone: 'Hovers above the reef', length: 'About 8 cm', eats: 'Drifting plankton',
    fact: 'It flicks its tall dorsal fin as a signal and shoots into a burrow at the first sign of trouble.' },
  { name: 'Six-line wrasse', latin: 'Pseudocheilinus hexataenia', size: 0.17, speed: 0.110, level: 0.38, range: 0.20, boldness: 0.7,
    zone: 'Threads between the rocks', length: 'About 8 cm', eats: 'Tiny worms and crustaceans',
    fact: 'At night it sleeps in a cocoon of its own mucus.' },
  { name: 'Yellow watchman goby', latin: 'Cryptocentrus cinctus', size: 0.17, speed: 0.032, level: 0.10, range: 0.04, boldness: 0.5,
    zone: 'On the sand', length: 'About 10 cm', eats: 'Small crustaceans',
    fact: 'It shares a burrow with a pistol shrimp. The nearly blind shrimp digs while the goby keeps watch.' },
  { name: 'Blue-green chromis', latin: 'Chromis viridis', size: 0.145, speed: 0.105, level: 0.74, range: 0.12, boldness: 0.6, group: 6,
    zone: 'Open upper water', length: 'About 8 cm', eats: 'Plankton',
    fact: 'Chromis feed in a loose shoal above branching coral and dive between the branches together when alarmed.' },
  { name: 'Mandarin dragonet', latin: 'Synchiropus splendidus', size: 0.17, speed: 0.032, level: 0.13, range: 0.06, boldness: 0.25,
    zone: 'Just above the sand', length: 'About 6 cm', eats: 'Copepods, all day long',
    fact: 'Its blue comes from real blue pigment. Most blue animals only bend light to look that way.' },
  { name: 'Lawnmower blenny', latin: 'Salarias fasciatus', size: 0.18, speed: 0.046, level: 0.22, range: 0.09, boldness: 0.55,
    zone: 'Low, over rock and sand', length: 'About 14 cm', eats: 'Algae',
    fact: 'It scrapes algae off rock with rows of fine, comb-like teeth.' },
  { name: 'Lionfish', latin: 'Pterois volitans', size: 0.235, speed: 0.048, level: 0.48, range: 0.13, boldness: 0.75, nocturnal: true,
    zone: 'Middle water, around overhangs', length: 'Up to 38 cm', eats: 'Small fish and shrimp',
    fact: 'Its spines are venomous. A real one would need a far bigger tank, and would eat most of these neighbours.' },
  { name: 'Betta', latin: 'Betta splendens', size: 0.195, speed: 0.050, level: 0.80, range: 0.08, boldness: 0.9,
    zone: 'Close to the surface', length: 'About 6 cm', eats: 'Insects and larvae',
    fact: 'It breathes air at the surface with a special organ. It is a freshwater fish, so it could only share a reef tank in a simulator.' },
  { name: 'Dwarf cuttlefish', latin: 'Sepia bandensis', size: 0.225, speed: 0.050, level: 0.30, range: 0.12, boldness: 0.65, nocturnal: true,
    zone: 'Cruises above the sand', length: 'About 7 cm', eats: 'Shrimp and small crabs',
    fact: 'It has three hearts, blue-green blood and skin that can change pattern in under a second.' },
]

/** The crawlers, in the same order as the bottom life in the simulation. */
export const CRAWLERS = [
  { name: 'Cleaner shrimp', latin: 'Lysmata amboinensis', zone: 'Rock and sand', length: 'About 5 cm', eats: 'Parasites and leftovers',
    fact: 'Fish queue up to have it pick parasites and dead skin off their bodies.' },
  { name: 'Cerith snail', latin: 'Cerithium', zone: 'Sand', length: 'About 3 cm', eats: 'Algae and detritus',
    fact: 'It burrows through the top of the sand by day and is busiest at night.' },
  { name: 'Hermit crab', latin: 'Paguroidea', zone: 'Rock and sand', length: 'About 3 cm', eats: 'Algae and leftovers',
    fact: 'It has a soft, curled abdomen and moves to a larger shell as it grows.' },
  { name: 'Starfish', latin: 'Asteroidea', zone: 'Sand', length: 'About 8 cm', eats: 'Detritus and small animals',
    fact: 'It has no brain and no blood. Sea water pumped through its body moves hundreds of tiny tube feet.' },
] as const

/** One of each species first, then the companions of the species that live in groups. */
export const ROSTER: readonly number[] = [
  ...SPECIES.map((_, i) => i),
  ...SPECIES.flatMap((species, i) => Array.from({ length: (species.group ?? 1) - 1 }, () => i)),
]
