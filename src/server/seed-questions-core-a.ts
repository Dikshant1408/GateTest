import type { SeedQuestion } from './seed-questions-ga.ts';
import { BST_DIAGRAM_SVG, DFA_EVEN_A_SVG } from './seed-diagrams.ts';

// 25 x 1-mark Core CS/IT questions = 25 marks
export const CORE_1MARK_QUESTIONS: SeedQuestion[] = [
  // Engineering Mathematics (3)
  {
    questionText:
      'What is the number of equivalence relations on a finite set with $3$ elements?',
    section: 'Core CS/IT',
    subject: 'Engineering Mathematics',
    topic: 'Discrete Mathematics',
    type: 'NAT',
    marks: 1,
    correctAnswer: '5',
    natMin: 5,
    natMax: 5,
    explanation:
      'The number of equivalence relations equals the Bell number $B_3$. Partitions of $\\{1,2,3\\}$: $\\{\\{1,2,3\\}\\}$, $\\{\\{1,2\\},\\{3\\}\\}$, $\\{\\{1,3\\},\\{2\\}\\}$, $\\{\\{2,3\\},\\{1\\}\\}$, $\\{\\{1\\},\\{2\\},\\{3\\}\\}$ — total $5$.',
    formulaOrConcept: 'Bell number $B_3 = 5$',
    difficulty: 'Easy',
    sourceYear: 2024,
    collectionType: 'Practice',
  },
  {
    questionText:
      'If $A$ is a $3 \\times 3$ matrix with eigenvalues $1, 2, -3$, what is $\\det(A^2)$?',
    section: 'Core CS/IT',
    subject: 'Engineering Mathematics',
    topic: 'Linear Algebra',
    type: 'NAT',
    marks: 1,
    correctAnswer: '36',
    natMin: 36,
    natMax: 36,
    explanation:
      '$\\det(A) = 1 \\times 2 \\times (-3) = -6$. Therefore $\\det(A^2) = (\\det A)^2 = (-6)^2 = 36$.',
    formulaOrConcept: '$\\det(A) = \\prod \\lambda_i$, $\\det(A^k) = (\\det A)^k$',
    difficulty: 'Easy',
    sourceYear: 2025,
    collectionType: 'Practice',
  },
  {
    questionText:
      'Evaluate $\\displaystyle \\lim_{x \\to 0} \\frac{\\sin(3x)}{\\tan(2x)}$.',
    section: 'Core CS/IT',
    subject: 'Engineering Mathematics',
    topic: 'Calculus',
    type: 'MCQ',
    marks: 1,
    options: [
      { label: 'A', text: '$\\frac{2}{3}$' },
      { label: 'B', text: '$1$' },
      { label: 'C', text: '$\\frac{3}{2}$' },
      { label: 'D', text: '$3$' },
    ],
    correctAnswer: 'C',
    explanation:
      'Using L’Hôpital’s rule or small-angle limits: $\\frac{\\sin(3x)}{3x} \\cdot \\frac{2x}{\\tan(2x)} \\cdot \\frac{3}{2} \\to \\frac{3}{2}$.',
    formulaOrConcept: '$\\lim_{x\\to 0}\\frac{\\sin ax}{\\tan bx} = \\frac{a}{b}$',
    difficulty: 'Easy',
    sourceYear: 2024,
    collectionType: 'Practice',
  },
  // Digital Logic (2)
  {
    questionText:
      'What is the minimum number of $2$-input NAND gates required to implement a $2$-input XOR gate?',
    section: 'Core CS/IT',
    subject: 'Digital Logic',
    topic: 'Logic Gates',
    type: 'NAT',
    marks: 1,
    correctAnswer: '4',
    natMin: 4,
    natMax: 4,
    explanation:
      'Standard optimal realization uses $4$ NAND gates: $t_1 = \\overline{AB}$, $t_2 = \\overline{A t_1}$, $t_3 = \\overline{B t_1}$, $A \\oplus B = \\overline{t_2 t_3}$.',
    formulaOrConcept: 'Universal gate minimization',
    difficulty: 'Easy',
    sourceYear: 2023,
    collectionType: 'Practice',
  },
  {
    questionText:
      'In $8$-bit two’s complement representation, what is the decimal value of `11110110`?',
    section: 'Core CS/IT',
    subject: 'Digital Logic',
    topic: 'Number Systems',
    type: 'NAT',
    marks: 1,
    correctAnswer: '-10',
    natMin: -10,
    natMax: -10,
    explanation:
      'MSB is $1$ (negative). Invert bits: `00001001`, add $1$: `00001010` $= 10$. So the value is $-10$.',
    formulaOrConcept: 'Two’s complement negation',
    difficulty: 'Easy',
    sourceYear: 2025,
    collectionType: 'Practice',
  },
  // COA (2)
  {
    questionText:
      'Which addressing mode is typically used to implement array indexing inside a loop with a fixed base address and a changing register offset?',
    section: 'Core CS/IT',
    subject: 'Computer Organization and Architecture',
    topic: 'Addressing Modes',
    type: 'MCQ',
    marks: 1,
    options: [
      { label: 'A', text: 'Immediate addressing' },
      { label: 'B', text: 'Indexed addressing' },
      { label: 'C', text: 'Implied addressing' },
      { label: 'D', text: 'Direct addressing' },
    ],
    correctAnswer: 'B',
    explanation:
      'In **indexed addressing**, Effective Address $= \\text{Base} + \\text{Index Register}$, directly matching `A[i]` traversal.',
    formulaOrConcept: '$EA = \\text{Base} + R_i$',
    difficulty: 'Easy',
    sourceYear: 2024,
    collectionType: 'Practice',
  },
  {
    questionText:
      'A CPU has a $32$-bit virtual address space and a page size of $4\\text{ KB}$. How many entries are in a single-level page table for a single process?',
    section: 'Core CS/IT',
    subject: 'Computer Organization and Architecture',
    topic: 'Cache & Virtual Memory',
    type: 'MCQ',
    marks: 1,
    options: [
      { label: 'A', text: '$2^{12}$' },
      { label: 'B', text: '$2^{18}$' },
      { label: 'C', text: '$2^{20}$' },
      { label: 'D', text: '$2^{22}$' },
    ],
    correctAnswer: 'C',
    explanation:
      'Page offset bits $= \\log_2(4\\text{ KB}) = \\log_2(2^{12}) = 12$. Page number bits $= 32 - 12 = 20$, giving $2^{20}$ page table entries.',
    formulaOrConcept: 'Entries $= 2^{VA - \\text{offset}}$',
    difficulty: 'Easy',
    sourceYear: 2025,
    collectionType: 'Practice',
  },
  // Programming and Data Structures (3)
  {
    questionText:
      'Consider the binary search tree shown below. What is its **postorder** traversal?',
    section: 'Core CS/IT',
    subject: 'Programming and Data Structures',
    topic: 'Trees & BST',
    type: 'MCQ',
    marks: 1,
    options: [
      { label: 'A', text: '20, 40, 30, 60, 80, 70, 50' },
      { label: 'B', text: '50, 30, 20, 40, 70, 60, 80' },
      { label: 'C', text: '20, 30, 40, 50, 60, 70, 80' },
      { label: 'D', text: '20, 40, 60, 80, 30, 70, 50' },
    ],
    correctAnswer: 'A',
    explanation:
      'Postorder visits **Left, Right, Root**: left subtree `(20, 40, 30)`, right subtree `(60, 80, 70)`, then root `50`.',
    formulaOrConcept: 'Postorder: Left → Right → Root',
    difficulty: 'Easy',
    sourceYear: 2024,
    collectionType: 'Practice',
    diagramUrl: BST_DIAGRAM_SVG,
    diagramCaption: 'Balanced Binary Search Tree rooted at 50',
  },
  {
    questionText:
      'What is the worst-case time complexity to insert an element into a binary **min-heap** containing $n$ elements?',
    section: 'Core CS/IT',
    subject: 'Programming and Data Structures',
    topic: 'Heaps',
    type: 'MCQ',
    marks: 1,
    options: [
      { label: 'A', text: '$\\Theta(1)$' },
      { label: 'B', text: '$\\Theta(\\log n)$' },
      { label: 'C', text: '$\\Theta(n)$' },
      { label: 'D', text: '$\\Theta(n \\log n)$' },
    ],
    correctAnswer: 'B',
    explanation:
      'The new element is appended at the bottom level and sifted up along at most the height of the complete binary tree, which is $\\lfloor \\log_2 n \\rfloor = \\Theta(\\log n)$.',
    formulaOrConcept: 'Binary heap height $= \\lfloor \\log_2 n \\rfloor$',
    difficulty: 'Easy',
    sourceYear: 2025,
    collectionType: 'Practice',
  },
  {
    questionText:
      'Which of the following data structures can implement a FIFO queue with amortized $\\Theta(1)$ enqueue and dequeue operations? *(Select all that apply)*',
    section: 'Core CS/IT',
    subject: 'Programming and Data Structures',
    topic: 'Stacks & Queues',
    type: 'MSQ',
    marks: 1,
    options: [
      { label: 'A', text: 'Two stacks' },
      { label: 'B', text: 'Circular array (dynamic resizing)' },
      { label: 'C', text: 'Singly linked list with head and tail pointers' },
      { label: 'D', text: 'Unordered binary search tree' },
    ],
    correctAnswer: 'A,B,C',
    explanation:
      'Two stacks give amortized $O(1)$ per operation; a dynamic circular array gives amortized $O(1)$; a singly linked list with head & tail gives worst-case $O(1)$.',
    formulaOrConcept: 'Amortized queue implementations',
    difficulty: 'Medium',
    sourceYear: 2025,
    collectionType: 'Practice',
  },
  // Algorithms (3)
  {
    questionText:
      'What is the solution to the recurrence $T(n) = 2T(n/2) + n$ with $T(1) = 1$?',
    section: 'Core CS/IT',
    subject: 'Algorithms',
    topic: 'Recurrences & Complexity',
    type: 'MCQ',
    marks: 1,
    options: [
      { label: 'A', text: '$\\Theta(n)$' },
      { label: 'B', text: '$\\Theta(n \\log n)$' },
      { label: 'C', text: '$\\Theta(n^2)$' },
      { label: 'D', text: '$\\Theta(\\log n)$' },
    ],
    correctAnswer: 'B',
    explanation:
      'By Master Theorem Case 2 ($a=2, b=2, f(n)=n=\\Theta(n^{\\log_2 2})$), $T(n) = \\Theta(n \\log n)$.',
    formulaOrConcept: 'Master Theorem Case 2',
    difficulty: 'Easy',
    sourceYear: 2024,
    collectionType: 'Practice',
  },
  {
    questionText:
      'Which sorting algorithm is **not** comparison-based and runs in $\\Theta(n + k)$ time when keys lie in $\\{0, 1, \\dots, k\\}$?',
    section: 'Core CS/IT',
    subject: 'Algorithms',
    topic: 'Sorting',
    type: 'MCQ',
    marks: 1,
    options: [
      { label: 'A', text: 'Merge Sort' },
      { label: 'B', text: 'Counting Sort' },
      { label: 'C', text: 'Heap Sort' },
      { label: 'D', text: 'Quick Sort' },
    ],
    correctAnswer: 'B',
    explanation:
      'Counting Sort uses key frequency buckets instead of pairwise comparisons, running in $\\Theta(n + k)$ time and space.',
    formulaOrConcept: 'Linear-time non-comparison sorting',
    difficulty: 'Easy',
    sourceYear: 2023,
    collectionType: 'Practice',
  },
  {
    questionText:
      'How many edges does a minimum spanning tree of a connected undirected graph with $17$ vertices and $42$ edges contain?',
    section: 'Core CS/IT',
    subject: 'Algorithms',
    topic: 'Greedy & MST',
    type: 'NAT',
    marks: 1,
    correctAnswer: '16',
    natMin: 16,
    natMax: 16,
    explanation:
      'Every spanning tree on $V$ vertices has exactly $V - 1$ edges. Thus $17 - 1 = 16$ edges.',
    formulaOrConcept: '$|E_{\\text{MST}}| = |V| - 1$',
    difficulty: 'Easy',
    sourceYear: 2025,
    collectionType: 'Practice',
  },
  // Theory of Computation (3)
  {
    questionText:
      'The DFA shown below accepts which language over $\\Sigma = \\{a, b\\}$?',
    section: 'Core CS/IT',
    subject: 'Theory of Computation',
    topic: 'Finite Automata',
    type: 'MCQ',
    marks: 1,
    options: [
      { label: 'A', text: 'Strings with an even number of $a$’s' },
      { label: 'B', text: 'Strings with an odd number of $a$’s' },
      { label: 'C', text: 'Strings ending with $a$' },
      { label: 'D', text: 'Strings with equal numbers of $a$ and $b$' },
    ],
    correctAnswer: 'A',
    explanation:
      'Transitions on `b` are self-loops. Transitions on `a` toggle between `q0` (accepting/start) and `q1` (non-accepting). Hence strings with an **even** number of `a`’s end in `q0`.',
    formulaOrConcept: 'Parity DFA state tracking',
    difficulty: 'Easy',
    sourceYear: 2024,
    collectionType: 'Practice',
    diagramUrl: DFA_EVEN_A_SVG,
    diagramCaption: 'Two-state DFA over {a, b} with accepting start state q0',
  },
  {
    questionText:
      'Which of the following languages is **not** context-free?',
    section: 'Core CS/IT',
    subject: 'Theory of Computation',
    topic: 'Context-Free Languages',
    type: 'MCQ',
    marks: 1,
    options: [
      { label: 'A', text: '$\\{a^n b^n \\mid n \\ge 0\\}$' },
      { label: 'B', text: '$\\{a^n b^n c^n \\mid n \\ge 0\\}$' },
      { label: 'C', text: '$\\{w w^R \\mid w \\in \\{a,b\\}^*\\}$' },
      { label: 'D', text: 'Balanced parentheses strings' },
    ],
    correctAnswer: 'B',
    explanation:
      '$\\{a^n b^n c^n \\mid n \\ge 0\\}$ fails the Pumping Lemma for CFLs because a single stack cannot simultaneously match three independent counts.',
    formulaOrConcept: 'Pumping Lemma for CFLs',
    difficulty: 'Easy',
    sourceYear: 2025,
    collectionType: 'Practice',
  },
  {
    questionText:
      'Which of the following problems are **undecidable**? *(Select all that apply)*',
    section: 'Core CS/IT',
    subject: 'Theory of Computation',
    topic: 'Decidability',
    type: 'MSQ',
    marks: 1,
    options: [
      { label: 'A', text: 'Halting problem for Turing machines' },
      { label: 'B', text: 'Emptiness problem for DFAs ($L(M) = \\emptyset$)' },
      { label: 'C', text: 'Equivalence problem for two CFGs ($L(G_1) = L(G_2)$)' },
      { label: 'D', text: 'Membership problem for CFGs' },
    ],
    correctAnswer: 'A,C',
    explanation:
      'Both the Halting Problem for TMs and CFG Equivalence are undecidable. DFA emptiness (BFS/DFS reachability) and CFG membership (CYK algorithm) are decidable.',
    formulaOrConcept: 'Decidability closure table',
    difficulty: 'Medium',
    sourceYear: 2025,
    collectionType: 'Practice',
  },
  // Compiler Design (2)
  {
    questionText:
      'Which parsing method is used by bottom-up shift-reduce parsers generated by Yacc/Bison?',
    section: 'Core CS/IT',
    subject: 'Compiler Design',
    topic: 'Syntax Analysis',
    type: 'MCQ',
    marks: 1,
    options: [
      { label: 'A', text: 'LL(1)' },
      { label: 'B', text: 'LALR(1)' },
      { label: 'C', text: 'Recursive Descent' },
      { label: 'D', text: 'Predictive Top-Down' },
    ],
    correctAnswer: 'B',
    explanation:
      'Yacc and Bison generate **LALR(1)** bottom-up shift-reduce parsers by merging LR(1) states that share identical core items.',
    formulaOrConcept: 'Bottom-up LR parser family',
    difficulty: 'Easy',
    sourceYear: 2024,
    collectionType: 'Practice',
  },
  {
    questionText:
      'In a compiler, **live variable analysis** is an example of which data-flow analysis direction?',
    section: 'Core CS/IT',
    subject: 'Compiler Design',
    topic: 'Code Optimization',
    type: 'MCQ',
    marks: 1,
    options: [
      { label: 'A', text: 'Forward may analysis' },
      { label: 'B', text: 'Forward must analysis' },
      { label: 'C', text: 'Backward may analysis' },
      { label: 'D', text: 'Backward must analysis' },
    ],
    correctAnswer: 'C',
    explanation:
      'A variable is live at program point $p$ if it **may** be used along some path **after** $p$, so information flows backward using union ($\\cup$) as the meet operator.',
    formulaOrConcept: '$\\text{in}[B] = \\text{use}_B \\cup (\\text{out}[B] - \\text{def}_B)$',
    difficulty: 'Medium',
    sourceYear: 2025,
    collectionType: 'Practice',
  },
  // Operating Systems (3)
  {
    questionText:
      'Which CPU scheduling algorithm minimizes average waiting time for a fixed set of processes arriving at time $0$?',
    section: 'Core CS/IT',
    subject: 'Operating Systems',
    topic: 'CPU Scheduling',
    type: 'MCQ',
    marks: 1,
    options: [
      { label: 'A', text: 'FCFS' },
      { label: 'B', text: 'Round Robin' },
      { label: 'C', text: 'Shortest Job First (SJF)' },
      { label: 'D', text: 'Priority (with highest ID first)' },
    ],
    correctAnswer: 'C',
    explanation:
      'By an exchange argument, executing shorter bursts first reduces the waiting time contribution to all subsequent jobs, making **SJF** provably optimal.',
    formulaOrConcept: 'Optimality of SJF',
    difficulty: 'Easy',
    sourceYear: 2024,
    collectionType: 'Practice',
  },
  {
    questionText:
      'Which of the following is **NOT** one of Coffman’s four necessary conditions for deadlock?',
    section: 'Core CS/IT',
    subject: 'Operating Systems',
    topic: 'Deadlocks',
    type: 'MCQ',
    marks: 1,
    options: [
      { label: 'A', text: 'Mutual Exclusion' },
      { label: 'B', text: 'Hold and Wait' },
      { label: 'C', text: 'Preemption' },
      { label: 'D', text: 'Circular Wait' },
    ],
    correctAnswer: 'C',
    explanation:
      'The necessary condition is **No Preemption** (resources cannot be forcibly taken away), not Preemption.',
    formulaOrConcept: 'Coffman conditions for deadlock',
    difficulty: 'Easy',
    sourceYear: 2023,
    collectionType: 'Practice',
  },
  {
    questionText:
      'A counting semaphore is initialized to $10$. Then $6$ `wait()` (P) operations and $4$ `signal()` (V) operations are completed on it. What is the final value of the semaphore?',
    section: 'Core CS/IT',
    subject: 'Operating Systems',
    topic: 'Synchronization',
    type: 'NAT',
    marks: 1,
    correctAnswer: '8',
    natMin: 8,
    natMax: 8,
    explanation:
      'Final value $= 10 - 6 + 4 = 8$.',
    formulaOrConcept: '$S_{\\text{final}} = S_0 - n_P + n_V$',
    difficulty: 'Easy',
    sourceYear: 2025,
    collectionType: 'Practice',
  },
  // Databases (2)
  {
    questionText:
      'Which normal form eliminates **transitive dependencies** of non-prime attributes on candidate keys?',
    section: 'Core CS/IT',
    subject: 'Databases',
    topic: 'Normalization',
    type: 'MCQ',
    marks: 1,
    options: [
      { label: 'A', text: '1NF' },
      { label: 'B', text: '2NF' },
      { label: 'C', text: '3NF' },
      { label: 'D', text: 'Unnormalized form' },
    ],
    correctAnswer: 'C',
    explanation:
      '**3NF** ensures every non-trivial FD $X \\to A$ has either $X$ as a superkey or $A$ as a prime attribute, removing transitive dependencies of non-prime attributes.',
    formulaOrConcept: '3NF definition',
    difficulty: 'Easy',
    sourceYear: 2024,
    collectionType: 'Practice',
  },
  {
    questionText:
      'Which of the following SQL statements is used to permanently commit changes inside a transaction?',
    section: 'Core CS/IT',
    subject: 'Databases',
    topic: 'Transactions & Concurrency',
    type: 'MCQ',
    marks: 1,
    options: [
      { label: 'A', text: 'ROLLBACK' },
      { label: 'B', text: 'COMMIT' },
      { label: 'C', text: 'GRANT' },
      { label: 'D', text: 'TRUNCATE' },
    ],
    correctAnswer: 'B',
    explanation:
      '`COMMIT` durably persists all modifications executed within the current database transaction.',
    formulaOrConcept: 'ACID Durability / TCL commands',
    difficulty: 'Easy',
    sourceYear: 2024,
    collectionType: 'Practice',
  },
  // Computer Networks (2)
  {
    questionText:
      'How many usable host IPv4 addresses are available in a `/26` subnet?',
    section: 'Core CS/IT',
    subject: 'Computer Networks',
    topic: 'IP Addressing & Subnetting',
    type: 'NAT',
    marks: 1,
    correctAnswer: '62',
    natMin: 62,
    natMax: 62,
    explanation:
      'Host bits $= 32 - 26 = 6$. Total addresses $= 2^6 = 64$. Subtracting network and broadcast addresses gives $64 - 2 = 62$.',
    formulaOrConcept: 'Usable hosts $= 2^{32-p} - 2$',
    difficulty: 'Easy',
    sourceYear: 2025,
    collectionType: 'Practice',
  },
  {
    questionText:
      'Which layer of the OSI model is responsible for reliable end-to-end delivery, flow control, and segmentation?',
    section: 'Core CS/IT',
    subject: 'Computer Networks',
    topic: 'Transport Layer',
    type: 'MCQ',
    marks: 1,
    options: [
      { label: 'A', text: 'Network Layer' },
      { label: 'B', text: 'Data Link Layer' },
      { label: 'C', text: 'Transport Layer' },
      { label: 'D', text: 'Session Layer' },
    ],
    correctAnswer: 'C',
    explanation:
      'The **Transport Layer** (e.g., TCP) provides end-to-end reliability, congestion/flow control, ordering, and segmentation.',
    formulaOrConcept: 'OSI Layer responsibilities',
    difficulty: 'Easy',
    sourceYear: 2023,
    collectionType: 'Practice',
  },
];
