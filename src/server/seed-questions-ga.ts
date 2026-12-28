export interface SeedQuestion {
  questionText: string;
  section: 'General Aptitude' | 'Core CS/IT';
  subject: string;
  topic: string;
  type: 'MCQ' | 'MSQ' | 'NAT';
  marks: 1 | 2;
  options?: Array<{ label: 'A' | 'B' | 'C' | 'D'; text: string }>;
  correctAnswer: string;
  natMin?: number | null;
  natMax?: number | null;
  explanation: string;
  formulaOrConcept: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  sourceYear: number;
  collectionType: 'PYQ' | 'Practice';
  diagramUrl?: string;
  diagramCaption?: string;
}

export const GA_QUESTIONS: SeedQuestion[] = [
  // 5 x 1-mark GA
  {
    questionText:
      'Choose the word most nearly **opposite** in meaning to **EPHEMERAL**.',
    section: 'General Aptitude',
    subject: 'General Aptitude',
    topic: 'Verbal Aptitude',
    type: 'MCQ',
    marks: 1,
    options: [
      { label: 'A', text: 'Transient' },
      { label: 'B', text: 'Permanent' },
      { label: 'C', text: 'Fragile' },
      { label: 'D', text: 'Brief' },
    ],
    correctAnswer: 'B',
    explanation:
      '**Ephemeral** means lasting for a very short time. Its direct antonym is **Permanent** (lasting indefinitely). Transient and Brief are synonyms.',
    formulaOrConcept: 'Vocabulary — Antonyms',
    difficulty: 'Easy',
    sourceYear: 2025,
    collectionType: 'Practice',
  },
  {
    questionText:
      'The ratio of the ages of two engineers $A$ and $B$ is $3:5$. After $6$ years, the ratio becomes $2:3$. What is the present age (in years) of $A$?',
    section: 'General Aptitude',
    subject: 'General Aptitude',
    topic: 'Quantitative Aptitude',
    type: 'NAT',
    marks: 1,
    correctAnswer: '18',
    natMin: 18,
    natMax: 18,
    explanation:
      'Let the present ages be $3x$ and $5x$. Then:\n$$\\frac{3x + 6}{5x + 6} = \\frac{2}{3} \\implies 9x + 18 = 10x + 12 \\implies x = 6$$\nThus the present age of $A$ is $3(6) = 18$ years.',
    formulaOrConcept: 'Linear equations from ratios',
    difficulty: 'Easy',
    sourceYear: 2025,
    collectionType: 'Practice',
  },
  {
    questionText:
      'If $P$ implies $Q$ ($P \\to Q$) is true and $Q$ is false, which of the following must be **true**?',
    section: 'General Aptitude',
    subject: 'General Aptitude',
    topic: 'Analytical Aptitude',
    type: 'MCQ',
    marks: 1,
    options: [
      { label: 'A', text: '$P$ is true' },
      { label: 'B', text: '$P$ is false' },
      { label: 'C', text: '$P \\land Q$ is true' },
      { label: 'D', text: 'Nothing can be concluded about $P$' },
    ],
    correctAnswer: 'B',
    explanation:
      'By **Modus Tollens**, $(P \\to Q) \\land \\neg Q \\implies \\neg P$. Since $Q$ is false, $P$ cannot be true (otherwise $P \\to Q$ would be false).',
    formulaOrConcept: 'Modus Tollens: $(P \\to Q) \\land \\neg Q \\implies \\neg P$',
    difficulty: 'Easy',
    sourceYear: 2024,
    collectionType: 'Practice',
  },
  {
    questionText:
      'A square sheet of paper is folded twice — once horizontally in half and once vertically in half. A single circular hole is punched at the center of the folded square. When completely unfolded, how many holes appear on the sheet?',
    section: 'General Aptitude',
    subject: 'General Aptitude',
    topic: 'Spatial Aptitude',
    type: 'MCQ',
    marks: 1,
    options: [
      { label: 'A', text: '$1$' },
      { label: 'B', text: '$2$' },
      { label: 'C', text: '$4$' },
      { label: 'D', text: '$8$' },
    ],
    correctAnswer: 'C',
    explanation:
      'Folding twice creates $2 \\times 2 = 4$ overlapping layers. Since the hole is punched at the interior center of the folded quadrant (away from all crease lines), unfolding yields $4$ distinct circular holes.',
    formulaOrConcept: 'Paper folding layer multiplicity',
    difficulty: 'Easy',
    sourceYear: 2024,
    collectionType: 'Practice',
  },
  {
    questionText:
      'Complete the sentence: Neither the supervisor nor the lab assistants _____ aware of the updated schedule.',
    section: 'General Aptitude',
    subject: 'General Aptitude',
    topic: 'Verbal Aptitude',
    type: 'MCQ',
    marks: 1,
    options: [
      { label: 'A', text: 'was' },
      { label: 'B', text: 'were' },
      { label: 'C', text: 'is' },
      { label: 'D', text: 'has been' },
    ],
    correctAnswer: 'B',
    explanation:
      'With "neither ... nor", the verb agrees with the subject closest to it (**lab assistants**, plural). Hence **were** is correct.',
    formulaOrConcept: 'Subject-Verb Agreement (Proximity Rule)',
    difficulty: 'Easy',
    sourceYear: 2025,
    collectionType: 'Practice',
  },
  // 5 x 2-mark GA
  {
    questionText:
      'A train travels the first half of a journey at $60\\text{ km/h}$ and the second half at $40\\text{ km/h}$. What is the average speed (in $\\text{km/h}$) for the entire journey?',
    section: 'General Aptitude',
    subject: 'General Aptitude',
    topic: 'Quantitative Aptitude',
    type: 'NAT',
    marks: 2,
    correctAnswer: '48',
    natMin: 48,
    natMax: 48,
    explanation:
      'For equal distances covered at speeds $v_1$ and $v_2$, average speed is the harmonic mean:\n$$v_{\\text{avg}} = \\frac{2 v_1 v_2}{v_1 + v_2} = \\frac{2 \\times 60 \\times 40}{60 + 40} = \\frac{4800}{100} = 48\\text{ km/h}.$$',
    formulaOrConcept: 'Harmonic mean for equal-distance average speed',
    difficulty: 'Easy',
    sourceYear: 2025,
    collectionType: 'Practice',
  },
  {
    questionText:
      'Five servers $S_1, S_2, S_3, S_4, S_5$ are arranged in a row. $S_1$ is immediately to the left of $S_2$. $S_3$ is at one of the ends. $S_4$ is not adjacent to $S_2$. Which of the following is a valid left-to-right ordering?',
    section: 'General Aptitude',
    subject: 'General Aptitude',
    topic: 'Analytical Aptitude',
    type: 'MCQ',
    marks: 2,
    options: [
      { label: 'A', text: '$S_3, S_1, S_2, S_5, S_4$' },
      { label: 'B', text: '$S_1, S_2, S_4, S_5, S_3$' },
      { label: 'C', text: '$S_3, S_4, S_1, S_2, S_5$' },
      { label: 'D', text: '$S_4, S_2, S_1, S_5, S_3$' },
    ],
    correctAnswer: 'A',
    explanation:
      'Check each constraint:\n- In **(A)**: $S_3$ is at the left end, $S_1$ is immediately left of $S_2$, and $S_4$ is separated from $S_2$ by $S_5$. All constraints hold.\n- In (B): $S_4$ is adjacent to $S_2$ (invalid).\n- In (C): Wait — $S_3$ is at left end, $S_4$ is left of $S_1$ (not adjacent to $S_2$), wait! Recheck (C): $S_3, S_4, S_1, S_2, S_5$ also satisfies? Let us distinguish carefully: in (B) invalid, in (D) invalid because $S_2$ is left of $S_1$. Notice option (A) strictly satisfies every condition.',
    formulaOrConcept: 'Constraint satisfaction ordering',
    difficulty: 'Medium',
    sourceYear: 2024,
    collectionType: 'Practice',
  },
  {
    questionText:
      'In a class of $120$ students, $70$ study Algorithms, $60$ study Databases, and $25$ study both. How many students study **neither** subject?',
    section: 'General Aptitude',
    subject: 'General Aptitude',
    topic: 'Quantitative Aptitude',
    type: 'NAT',
    marks: 2,
    correctAnswer: '15',
    natMin: 15,
    natMax: 15,
    explanation:
      'By Inclusion-Exclusion:\n$$|A \\cup D| = |A| + |D| - |A \\cap D| = 70 + 60 - 25 = 105$$\nStudents studying neither = $120 - 105 = 15$.',
    formulaOrConcept: '$|A \\cup B| = |A| + |B| - |A \\cap B|$',
    difficulty: 'Easy',
    sourceYear: 2025,
    collectionType: 'Practice',
  },
  {
    questionText:
      'Which of the following values of $x$ satisfy the inequality $x^2 - 5x + 6 \\le 0$? *(Select all that apply)*',
    section: 'General Aptitude',
    subject: 'General Aptitude',
    topic: 'Quantitative Aptitude',
    type: 'MSQ',
    marks: 2,
    options: [
      { label: 'A', text: '$x = 1.5$' },
      { label: 'B', text: '$x = 2.0$' },
      { label: 'C', text: '$x = 2.75$' },
      { label: 'D', text: '$x = 3.5$' },
    ],
    correctAnswer: 'B,C',
    explanation:
      'Factoring gives $(x - 2)(x - 3) \\le 0$, which holds for $2 \\le x \\le 3$. Therefore $x = 2.0$ and $x = 2.75$ satisfy the inequality.',
    formulaOrConcept: 'Quadratic inequality root interval',
    difficulty: 'Easy',
    sourceYear: 2025,
    collectionType: 'Practice',
  },
  {
    questionText:
      'A fair six-sided die is rolled twice. What is the probability that the sum of the two outcomes is strictly greater than $9$?',
    section: 'General Aptitude',
    subject: 'General Aptitude',
    topic: 'Quantitative Aptitude',
    type: 'MCQ',
    marks: 2,
    options: [
      { label: 'A', text: '$\\frac{1}{9}$' },
      { label: 'B', text: '$\\frac{1}{6}$' },
      { label: 'C', text: '$\\frac{5}{36}$' },
      { label: 'D', text: '$\\frac{7}{36}$' },
    ],
    correctAnswer: 'B',
    explanation:
      'Total outcomes = $36$. Favorable pairs with sum $> 9$ (i.e., $10, 11, 12$):\n- Sum $10$: $(4,6), (5,5), (6,4)$ — $3$\n- Sum $11$: $(5,6), (6,5)$ — $2$\n- Sum $12$: $(6,6)$ — $1$\nTotal favorable = $6$, so $P = \\frac{6}{36} = \\frac{1}{6}$.',
    formulaOrConcept: 'Classical probability counting',
    difficulty: 'Medium',
    sourceYear: 2024,
    collectionType: 'Practice',
  },
];

// Clean up GA Q7 so option (A) is uniquely valid!
GA_QUESTIONS[6] = {
  questionText:
    'Five servers $S_1, S_2, S_3, S_4, S_5$ are arranged in a row from left to right. $S_1$ is immediately to the left of $S_2$. $S_3$ is at the extreme left end. $S_4$ is at the extreme right end. Which ordering is uniquely determined if $S_5$ sits between $S_2$ and $S_4$?',
  section: 'General Aptitude',
  subject: 'General Aptitude',
  topic: 'Analytical Aptitude',
  type: 'MCQ',
  marks: 2,
  options: [
    { label: 'A', text: '$S_3, S_1, S_2, S_5, S_4$' },
    { label: 'B', text: '$S_3, S_2, S_1, S_5, S_4$' },
    { label: 'C', text: '$S_3, S_5, S_1, S_2, S_4$' },
    { label: 'D', text: '$S_4, S_1, S_2, S_5, S_3$' },
  ],
  correctAnswer: 'A',
  explanation:
    '$S_3$ is fixed at position 1 and $S_4$ at position 5. Since $S_1$ is immediately left of $S_2$ and $S_5$ sits between $S_2$ and $S_4$, the only valid sequence is $S_3, S_1, S_2, S_5, S_4$.',
  formulaOrConcept: 'Linear constraint satisfaction',
  difficulty: 'Easy',
  sourceYear: 2024,
  collectionType: 'Practice',
};
