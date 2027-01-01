export type CategoryId = 'animals' | 'food' | 'objects' | 'nature';

export interface VocabItem {
  id: string;
  indonesian: string;
  english: string;
}

export interface Category {
  id: CategoryId;
  name: string;
  indonesianName: string;
  accentHex: string;
  items: VocabItem[];
}

export interface QuizOption {
  letter: 'A' | 'B' | 'C' | 'D';
  word: string;
  isCorrect: boolean;
}

export interface QuizQuestion {
  id: string;
  categoryId: CategoryId;
  indonesian: string;
  correctEnglish: string;
  options: QuizOption[];
  correctLetter: 'A' | 'B' | 'C' | 'D';
}

export const OPTION_LETTERS: ReadonlyArray<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];

export const CATEGORIES: Category[] = [
  {
    id: 'animals',
    name: 'Animals',
    indonesianName: 'Hewan',
    accentHex: '#0284C7',
    items: [
      { id: 'an-1', indonesian: 'GAJAH', english: 'Elephant' },
      { id: 'an-2', indonesian: 'KUCING', english: 'Cat' },
      { id: 'an-3', indonesian: 'ANJING', english: 'Dog' },
      { id: 'an-4', indonesian: 'SINGA', english: 'Lion' },
      { id: 'an-5', indonesian: 'HARIMAU', english: 'Tiger' },
      { id: 'an-6', indonesian: 'BURUNG', english: 'Bird' },
      { id: 'an-7', indonesian: 'IKAN', english: 'Fish' },
      { id: 'an-8', indonesian: 'KELINCI', english: 'Rabbit' },
      { id: 'an-9', indonesian: 'MONYET', english: 'Monkey' },
      { id: 'an-10', indonesian: 'SAPI', english: 'Cow' },
      { id: 'an-11', indonesian: 'KUDA', english: 'Horse' },
      { id: 'an-12', indonesian: 'BEBEK', english: 'Duck' },
      { id: 'an-13', indonesian: 'AYAM', english: 'Chicken' },
      { id: 'an-14', indonesian: 'KAMBING', english: 'Goat' },
      { id: 'an-15', indonesian: 'DOMBA', english: 'Sheep' },
      { id: 'an-16', indonesian: 'BERUANG', english: 'Bear' },
      { id: 'an-17', indonesian: 'JERAPAH', english: 'Giraffe' },
      { id: 'an-18', indonesian: 'KURA-KURA', english: 'Turtle' },
      { id: 'an-19', indonesian: 'KATAK', english: 'Frog' },
      { id: 'an-20', indonesian: 'KUPU-KUPU', english: 'Butterfly' },
    ],
  },
  {
    id: 'food',
    name: 'Fruits & Food',
    indonesianName: 'Buah & Makanan',
    accentHex: '#0D9488',
    items: [
      { id: 'fd-1', indonesian: 'APEL', english: 'Apple' },
      { id: 'fd-2', indonesian: 'PISANG', english: 'Banana' },
      { id: 'fd-3', indonesian: 'JERUK', english: 'Orange' },
      { id: 'fd-4', indonesian: 'MANGGA', english: 'Mango' },
      { id: 'fd-5', indonesian: 'SEMANGKA', english: 'Watermelon' },
      { id: 'fd-6', indonesian: 'ANGGUR', english: 'Grape' },
      { id: 'fd-7', indonesian: 'NANAS', english: 'Pineapple' },
      { id: 'fd-8', indonesian: 'STROBERI', english: 'Strawberry' },
      { id: 'fd-9', indonesian: 'KELAPA', english: 'Coconut' },
      { id: 'fd-10', indonesian: 'MELON', english: 'Melon' },
      { id: 'fd-11', indonesian: 'NASI', english: 'Rice' },
      { id: 'fd-12', indonesian: 'ROTI', english: 'Bread' },
      { id: 'fd-13', indonesian: 'TELUR', english: 'Egg' },
      { id: 'fd-14', indonesian: 'SUSU', english: 'Milk' },
      { id: 'fd-15', indonesian: 'AIR', english: 'Water' },
      { id: 'fd-16', indonesian: 'KEJU', english: 'Cheese' },
      { id: 'fd-17', indonesian: 'KUE', english: 'Cake' },
      { id: 'fd-18', indonesian: 'SUP', english: 'Soup' },
      { id: 'fd-19', indonesian: 'WORTEL', english: 'Carrot' },
      { id: 'fd-20', indonesian: 'TOMAT', english: 'Tomato' },
    ],
  },
  {
    id: 'objects',
    name: 'Daily Objects',
    indonesianName: 'Benda Sehari-hari',
    accentHex: '#D97706',
    items: [
      { id: 'ob-1', indonesian: 'BUKU', english: 'Book' },
      { id: 'ob-2', indonesian: 'PENSIL', english: 'Pencil' },
      { id: 'ob-3', indonesian: 'MEJA', english: 'Table' },
      { id: 'ob-4', indonesian: 'KURSI', english: 'Chair' },
      { id: 'ob-5', indonesian: 'PINTU', english: 'Door' },
      { id: 'ob-6', indonesian: 'JENDELA', english: 'Window' },
      { id: 'ob-7', indonesian: 'LAMPU', english: 'Lamp' },
      { id: 'ob-8', indonesian: 'JAM', english: 'Clock' },
      { id: 'ob-9', indonesian: 'TAS', english: 'Bag' },
      { id: 'ob-10', indonesian: 'SEPATU', english: 'Shoe' },
      { id: 'ob-11', indonesian: 'TOPI', english: 'Hat' },
      { id: 'ob-12', indonesian: 'BAJU', english: 'Shirt' },
      { id: 'ob-13', indonesian: 'BOLA', english: 'Ball' },
      { id: 'ob-14', indonesian: 'SENDOK', english: 'Spoon' },
      { id: 'ob-15', indonesian: 'GARPU', english: 'Fork' },
      { id: 'ob-16', indonesian: 'PIRING', english: 'Plate' },
      { id: 'ob-17', indonesian: 'GELAS', english: 'Glass' },
      { id: 'ob-18', indonesian: 'PAYUNG', english: 'Umbrella' },
      { id: 'ob-19', indonesian: 'KUNCI', english: 'Key' },
      { id: 'ob-20', indonesian: 'SISIR', english: 'Comb' },
    ],
  },
  {
    id: 'nature',
    name: 'Nature & Colors',
    indonesianName: 'Alam & Warna',
    accentHex: '#E11D48',
    items: [
      { id: 'nt-1', indonesian: 'MATAHARI', english: 'Sun' },
      { id: 'nt-2', indonesian: 'BULAN', english: 'Moon' },
      { id: 'nt-3', indonesian: 'BINTANG', english: 'Star' },
      { id: 'nt-4', indonesian: 'AWAN', english: 'Cloud' },
      { id: 'nt-5', indonesian: 'HUJAN', english: 'Rain' },
      { id: 'nt-6', indonesian: 'PELANGI', english: 'Rainbow' },
      { id: 'nt-7', indonesian: 'POHON', english: 'Tree' },
      { id: 'nt-8', indonesian: 'BUNGA', english: 'Flower' },
      { id: 'nt-9', indonesian: 'DAUN', english: 'Leaf' },
      { id: 'nt-10', indonesian: 'GUNUNG', english: 'Mountain' },
      { id: 'nt-11', indonesian: 'SUNGAI', english: 'River' },
      { id: 'nt-12', indonesian: 'LAUT', english: 'Ocean' },
      { id: 'nt-13', indonesian: 'BATU', english: 'Stone' },
      { id: 'nt-14', indonesian: 'MERAH', english: 'Red' },
      { id: 'nt-15', indonesian: 'BIRU', english: 'Blue' },
      { id: 'nt-16', indonesian: 'KUNING', english: 'Yellow' },
      { id: 'nt-17', indonesian: 'HIJAU', english: 'Green' },
      { id: 'nt-18', indonesian: 'PUTIH', english: 'White' },
      { id: 'nt-19', indonesian: 'HITAM', english: 'Black' },
      { id: 'nt-20', indonesian: 'UNGU', english: 'Purple' },
    ],
  },
];

function shuffleArray<T>(input: readonly T[]): T[] {
  const arr = [...input];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function getCategoryById(id: CategoryId): Category {
  const match = CATEGORIES.find((category) => category.id === id);
  return match ?? CATEGORIES[0];
}

export function buildQuizQuestions(categoryId: CategoryId): QuizQuestion[] {
  const category = getCategoryById(categoryId);
  const shuffledItems = shuffleArray(category.items);

  return shuffledItems.map((item) => {
    const distinctDistractors = shuffleArray(
      category.items
        .map((candidate) => candidate.english)
        .filter((word) => word.toLowerCase() !== item.english.toLowerCase())
    );

    const uniqueWords: string[] = [item.english];
    for (const candidate of distinctDistractors) {
      if (uniqueWords.length === 4) break;
      if (!uniqueWords.some((existing) => existing.toLowerCase() === candidate.toLowerCase())) {
        uniqueWords.push(candidate);
      }
    }

    const randomizedWords = shuffleArray(uniqueWords);
    const options: QuizOption[] = randomizedWords.map((word, index) => ({
      letter: OPTION_LETTERS[index],
      word,
      isCorrect: word === item.english,
    }));

    const correctOption = options.find((option) => option.isCorrect) ?? options[0];

    return {
      id: `${category.id}-${item.id}`,
      categoryId: category.id,
      indonesian: item.indonesian,
      correctEnglish: item.english,
      options,
      correctLetter: correctOption.letter,
    };
  });
}

export const CORRECT_MESSAGES: readonly string[] = [
  'Awesome listening!',
  'You got it right!',
  'Great ears!',
  'Super job!',
  'Well done!',
  'Spot on!',
];

export const INCORRECT_MESSAGES: readonly string[] = [
  'Nice try! Keep listening.',
  'Almost there! Listen to the right word.',
  'Good effort! You will get the next one.',
  'Keep going, your ears are learning!',
];

export function pickEncouragement(isCorrect: boolean, seedIndex: number): string {
  const list = isCorrect ? CORRECT_MESSAGES : INCORRECT_MESSAGES;
  return list[seedIndex % list.length];
}
