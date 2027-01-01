import type { CategoryId } from '../data/vocabulary';
import type { AnsweredRecord } from '../components/QuizStage';

export type GradeLetter =
  | 'A+'
  | 'A'
  | 'A-'
  | 'B+'
  | 'B'
  | 'B-'
  | 'C+'
  | 'C'
  | 'C-'
  | 'D'
  | 'F';

export interface GradeInfo {
  letter: GradeLetter;
  remark: string;
  encouragement: string;
  tone: 'excellent' | 'good' | 'fair' | 'needs-practice';
}

export interface SubtopicStat {
  name: string;
  correct: number;
  total: number;
  percentage: number;
  needsImprovement: boolean;
}

export interface PerformanceAnalysis {
  grade: GradeInfo;
  percentage: number;
  subtopics: SubtopicStat[];
  strongAreas: SubtopicStat[];
  improvementAreas: SubtopicStat[];
  tips: string[];
  missedRecords: AnsweredRecord[];
}

// Natural sub-groups inside each 20-word category for meaningful improvement feedback
const WORD_SUBTOPIC_MAP: Record<string, string> = {
  // Animals (Hewan)
  Elephant: 'Wild animals',
  Lion: 'Wild animals',
  Tiger: 'Wild animals',
  Monkey: 'Wild animals',
  Bear: 'Wild animals',
  Giraffe: 'Wild animals',
  Cat: 'Pets & farm animals',
  Dog: 'Pets & farm animals',
  Rabbit: 'Pets & farm animals',
  Cow: 'Pets & farm animals',
  Horse: 'Pets & farm animals',
  Duck: 'Pets & farm animals',
  Chicken: 'Pets & farm animals',
  Goat: 'Pets & farm animals',
  Sheep: 'Pets & farm animals',
  Bird: 'Small & water creatures',
  Fish: 'Small & water creatures',
  Turtle: 'Small & water creatures',
  Frog: 'Small & water creatures',
  Butterfly: 'Small & water creatures',

  // Fruits & Food (Buah & Makanan)
  Apple: 'Fruits',
  Banana: 'Fruits',
  Orange: 'Fruits',
  Mango: 'Fruits',
  Watermelon: 'Fruits',
  Grape: 'Fruits',
  Pineapple: 'Fruits',
  Strawberry: 'Fruits',
  Coconut: 'Fruits',
  Melon: 'Fruits',
  Rice: 'Everyday meals & drinks',
  Bread: 'Everyday meals & drinks',
  Egg: 'Everyday meals & drinks',
  Milk: 'Everyday meals & drinks',
  Water: 'Everyday meals & drinks',
  Cheese: 'Everyday meals & drinks',
  Soup: 'Everyday meals & drinks',
  Cake: 'Treats & vegetables',
  Carrot: 'Treats & vegetables',
  Tomato: 'Treats & vegetables',

  // Daily Objects (Benda Sehari-hari)
  Book: 'Home & school',
  Pencil: 'Home & school',
  Table: 'Home & school',
  Chair: 'Home & school',
  Door: 'Home & school',
  Window: 'Home & school',
  Lamp: 'Home & school',
  Clock: 'Home & school',
  Bag: 'Clothes & personal items',
  Shoe: 'Clothes & personal items',
  Hat: 'Clothes & personal items',
  Shirt: 'Clothes & personal items',
  Ball: 'Clothes & personal items',
  Umbrella: 'Clothes & personal items',
  Key: 'Clothes & personal items',
  Comb: 'Clothes & personal items',
  Spoon: 'Dining items',
  Fork: 'Dining items',
  Plate: 'Dining items',
  Glass: 'Dining items',

  // Nature & Colors (Alam & Warna)
  Sun: 'Sky & weather',
  Moon: 'Sky & weather',
  Star: 'Sky & weather',
  Cloud: 'Sky & weather',
  Rain: 'Sky & weather',
  Rainbow: 'Sky & weather',
  Tree: 'Earth & plants',
  Flower: 'Earth & plants',
  Leaf: 'Earth & plants',
  Mountain: 'Earth & plants',
  River: 'Earth & plants',
  Ocean: 'Earth & plants',
  Stone: 'Earth & plants',
  Red: 'Colors',
  Blue: 'Colors',
  Yellow: 'Colors',
  Green: 'Colors',
  White: 'Colors',
  Black: 'Colors',
  Purple: 'Colors',
};

const CATEGORY_FALLBACK_GROUP: Record<CategoryId, string> = {
  animals: 'Animals',
  food: 'Fruits & food',
  objects: 'Daily objects',
  nature: 'Nature & colors',
};

export function getGradeInfo(correct: number, total: number): GradeInfo {
  const percentage = total > 0 ? Math.round((correct / total) * 100) : 0;

  if (percentage >= 95) {
    return {
      letter: 'A+',
      remark: 'Outstanding!',
      encouragement: 'Your listening skills are extraordinary. You caught nearly every English word by ear.',
      tone: 'excellent',
    };
  }
  if (percentage >= 90) {
    return {
      letter: 'A',
      remark: 'Excellent work!',
      encouragement: 'You listened with great focus and recognized almost every English word.',
      tone: 'excellent',
    };
  }
  if (percentage >= 85) {
    return {
      letter: 'A-',
      remark: 'Great listening!',
      encouragement: 'Really strong result! Just one or two words left to master.',
      tone: 'excellent',
    };
  }
  if (percentage >= 80) {
    return {
      letter: 'B+',
      remark: 'Very good!',
      encouragement: 'You matched most words correctly. A quick replay of the missed words will boost you to an A.',
      tone: 'good',
    };
  }
  if (percentage >= 75) {
    return {
      letter: 'B',
      remark: 'Good job!',
      encouragement: 'Solid listening! Reviewing a few tricky words below will make your next round even stronger.',
      tone: 'good',
    };
  }
  if (percentage >= 70) {
    return {
      letter: 'B-',
      remark: 'Nice progress!',
      encouragement: 'You are building strong English listening habits. Keep practicing the words below.',
      tone: 'good',
    };
  }
  if (percentage >= 65) {
    return {
      letter: 'C+',
      remark: 'Keep practicing!',
      encouragement: 'Good effort! Try replaying the missed words slowly to hear every sound clearly.',
      tone: 'fair',
    };
  }
  if (percentage >= 60) {
    return {
      letter: 'C',
      remark: 'Steady effort!',
      encouragement: 'You already know many words. Spend a little extra time on the areas listed below.',
      tone: 'fair',
    };
  }
  if (percentage >= 55) {
    return {
      letter: 'C-',
      remark: 'Getting better!',
      encouragement: 'You are learning every time you listen. Try Slow Speed for your next round.',
      tone: 'fair',
    };
  }
  if (percentage >= 45) {
    return {
      letter: 'D',
      remark: 'Needs more practice',
      encouragement: 'Nice try! Listen to all four speakers closely before choosing and replay tricky words.',
      tone: 'needs-practice',
    };
  }
  return {
    letter: 'F',
    remark: 'Let us practice together',
    encouragement: 'Every great listener starts here. Turn on Slow Speed and review the words below one by one.',
    tone: 'needs-practice',
  };
}

export function analyzeQuizPerformance(
  categoryId: CategoryId,
  records: AnsweredRecord[]
): PerformanceAnalysis {
  const total = records.length;
  const correct = records.filter((item) => item.isCorrect).length;
  const percentage = total > 0 ? Math.round((correct / total) * 100) : 0;
  const grade = getGradeInfo(correct, total);
  const missedRecords = records.filter((item) => !item.isCorrect);

  const grouped = new Map<string, { correct: number; total: number }>();

  for (const record of records) {
    const groupName =
      WORD_SUBTOPIC_MAP[record.question.correctEnglish] ??
      CATEGORY_FALLBACK_GROUP[categoryId];
    const current = grouped.get(groupName) ?? { correct: 0, total: 0 };
    current.total += 1;
    if (record.isCorrect) {
      current.correct += 1;
    }
    grouped.set(groupName, current);
  }

  const subtopics: SubtopicStat[] = Array.from(grouped.entries())
    .map(([name, counts]) => {
      const pct = counts.total > 0 ? Math.round((counts.correct / counts.total) * 100) : 0;
      return {
        name,
        correct: counts.correct,
        total: counts.total,
        percentage: pct,
        needsImprovement: pct < 80,
      };
    })
    .sort((a, b) => a.percentage - b.percentage);

  const improvementAreas = subtopics.filter((item) => item.needsImprovement);
  const strongAreas = subtopics.filter((item) => !item.needsImprovement);

  const tips: string[] = [];

  if (missedRecords.length === 0) {
    tips.push(
      'You answered every question right. Try another category or a different AI voiceover to challenge your ears even more.'
    );
  } else {
    if (improvementAreas.length > 0) {
      const focusNames = improvementAreas.map((area) => area.name).join(' and ');
      tips.push(
        `Focus on ${focusNames}. Tap the speaker button next to each missed word below to hear it again.`
      );
    }

    const skippedListeningCount = missedRecords.filter(
      (record) => record.heardCount < 4
    ).length;
    if (skippedListeningCount >= 2) {
      tips.push(
        `Listen to all four choices first. On ${skippedListeningCount} missed questions, not all 4 speaker buttons were played before submitting.`
      );
    }

    const longWordMisses = missedRecords.filter(
      (record) => record.question.correctEnglish.length >= 7
    );
    if (longWordMisses.length >= 2) {
      const examples = longWordMisses
        .slice(0, 3)
        .map((r) => r.question.correctEnglish)
        .join(', ');
      tips.push(
        `Longer words (${examples}) needed extra practice. Switching to Slow Speed helps you catch every syllable.`
      );
    }

    if (tips.length === 0) {
      tips.push(
        'Replay the missed words a few times, then try the quiz again to see your grade climb.'
      );
    }
  }

  return {
    grade,
    percentage,
    subtopics,
    strongAreas,
    improvementAreas,
    tips,
    missedRecords,
  };
}
