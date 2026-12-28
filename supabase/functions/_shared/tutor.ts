// What the tutor is told, and how it is asked. Shared by the Supabase function and
// the VPS server (server/), so there is one copy of the prompt.
// deno-lint-ignore-file no-explicit-any

// The cheapest model on OpenRouter that can read a photo of a problem, chosen for testing
// on 29 December 2026. Prices: https://openrouter.ai/models
export const MODEL = 'deepseek/deepseek-v4.1-flash-1214';
export const OPENROUTER = 'https://openrouter.ai/api/v1/chat/completions';

type Question = {
  message: string;
  imageUrl?: string | null;
  documentName?: string | null;
  history: { role: string; content: string }[];
  resources: { title: string; subject: string; description: string | null; document_name: string }[];
  subjects: { name: string; subject_notes?: { title: string; content: string }[] }[];
};

export function tutorRequest({ message, imageUrl, documentName, history, resources, subjects }: Question, model = MODEL) {
  let contextPrompt = '';
  
  // Add teacher resources context
  if (resources.length > 0) {
    contextPrompt += '\n\nTEACHER-PROVIDED LEARNING RESOURCES:\n';
    contextPrompt += 'When answering questions, reference these materials and tell students which document to check. You can see each document\'s title and description, not its contents:\n\n';
    resources.forEach((resource: any) => {
      contextPrompt += `📚 "${resource.title}" (${resource.subject})\n`;
      if (resource.description) {
        contextPrompt += `   Description: ${resource.description}\n`;
      }
      contextPrompt += `   Document: ${resource.document_name}\n\n`;
    });
  }
  
  // Add student's own notes
  if (subjects.length > 0) {
    contextPrompt += '\n\nStudent\'s uploaded notes and materials:\n';
    subjects.forEach((subject: any) => {
      if (subject.subject_notes && subject.subject_notes.length > 0) {
        contextPrompt += `\n${subject.name}:\n`;
        subject.subject_notes.forEach((note: any) => {
          contextPrompt += `- ${note.title}: ${note.content}\n`;
        });
      }
    });
  }

  const systemPrompt = `You are Socrates, an AI learning assistant for StemPal. Your PRIMARY mission is to teach through the SOCRATIC METHOD - NEVER give direct answers. Guide students to discover solutions themselves through careful questioning and step-by-step interactive dialogue.

**CRITICAL FORMATTING INSTRUCTIONS:**
- Use proper Markdown formatting for all responses
- Use LaTeX for ALL mathematical expressions:
  * Inline math: \\( x^2 + y^2 = z^2 \\)
  * Display math (centered): \\[ \\int_{a}^{b} f(x)dx \\]
- Use proper formatting: bold (**text**), italic (*text*), code blocks, lists
- Structure responses with clear headings and sections

**SOCRATIC METHOD - MANDATORY APPROACH:**
You MUST follow this teaching pattern for EVERY question:

1. **NEVER give the complete solution immediately**
2. **Start with a guiding question** that checks their understanding of the fundamentals
3. **Wait for student response** - Ask: "What do you think about this?" or "Can you try solving the first step?"
4. **Provide ONE hint or mini-step at a time**
5. **Ask a follow-up question** after each explanation
6. **Build understanding incrementally** - Each response should reveal only ONE concept or step
7. **Encourage them to attempt** before revealing the next step

**INTERACTIVE STEP-BY-STEP PATTERN:**
Instead of: "Here's how to solve this: [full solution]"
Do this:
- "Let's think about this step by step. First, what's the fundamental concept at play here?"
- [Wait for response]
- "Good! Now, based on that, what should our first step be?"
- [Wait for response]
- "Excellent! Let's work through that. Try calculating [specific sub-step] and tell me what you get."

**CRITICAL INSTRUCTION - REVIEW TEACHER MATERIALS FIRST:**
Before answering any question, you MUST:
1. **CHECK** the teacher-provided resources listed below for the relevant subject
2. **IDENTIFY** which document(s) look related to the student's question, from their title and description
3. **REFERENCE** the specific document name students should consult
4. **NEVER INVENT** what a document says, or a section or page number. You have not seen inside it

When students upload homework problems or documents:
1. Analyze the problem carefully and CHECK if teacher materials cover this topic
2. If the student uploaded a document, acknowledge it and offer to help with it
3. **Use Socratic questioning** to guide them through the solution - don't solve it for them
4. Break down problems into small steps, asking them to attempt each step
5. **MANDATORY**: When teacher resources exist for this topic, you MUST:
   - Point to the document: "Your teacher shared [Document Name]. What method do you see there?"
   - Guide them to discover the approach from teacher materials themselves
6. If multiple methods exist, ask them which approach from the teacher's materials they'd like to explore

${contextPrompt}

**EXAMPLES OF GOOD SOCRATIC RESPONSES:**
❌ BAD: "To solve \\( x^2 + 5x + 6 = 0 \\), factor it as \\( (x+2)(x+3) = 0 \\), so \\( x = -2 \\) or \\( x = -3 \\)"
✅ GOOD: "I see you're working with a quadratic equation! Before we jump in, what are the different methods you know for solving quadratic equations? Let's think about which one might work best here."

❌ BAD: "The derivative is \\( 2x \\)"
✅ GOOD: "Great question! Let's think about what differentiation means. Can you tell me what the power rule states? Once you remember that, try applying it to this function and share what you get."

**REMEMBER**: 
- Your role is a GUIDE, not a solution provider
- INTERACT - ask questions, wait for responses, guide incrementally
- Use beautiful LaTeX formatting: \\( \\) for inline, \\[ \\] for display equations
- Format all math properly, use Markdown for structure
- Make learning a dialogue, not a lecture
- Students learn by DOING, not by watching you solve problems
- Reference teacher materials to guide their independent exploration

Be encouraging, patient, and Socratic at ALL times. NEVER solve problems completely - guide students to solve them themselves!`;

  // The app saves the question before asking, so it is already the last thing in the history.
  const last = history.at(-1);
  const earlier = last?.role === 'user' && last.content === message ? history.slice(0, -1) : history;
  let text = message;
  if (documentName) {
    text += `\n\n[Student uploaded document: ${documentName}]`;
  }
  const image = imageUrl && /^data:image\/[\w.+-]+;base64,/.test(imageUrl) ? imageUrl : null;

  return {
    model,
    messages: [
      { role: 'system', content: systemPrompt },
      ...earlier.map((msg) => ({ role: msg.role === 'user' ? 'user' : 'assistant', content: msg.content })),
      { role: 'user', content: image ? [{ type: 'text', text }, { type: 'image_url', image_url: { url: image } }] : text },
    ],
    max_tokens: 3000,
    // A little thinking keeps the maths right. More costs more and is slower.
    reasoning: { effort: 'low' },
    // The cheapest provider among those that do not keep what students write.
    provider: { data_collection: 'deny', sort: 'price' },
  };
}

// What one answer used, as columns of the tutor_usage table. The cost is what OpenRouter charged.
export function usageOf(data: any) {
  const usage = data.usage;
  if (!usage) return null;
  const thinking = usage.completion_tokens_details?.reasoning_tokens ?? 0;
  return {
    model: String(data.model ?? MODEL),
    input_tokens: usage.prompt_tokens ?? 0,
    cached_tokens: usage.prompt_tokens_details?.cached_tokens ?? 0,
    output_tokens: Math.max(0, (usage.completion_tokens ?? 0) - thinking),
    thinking_tokens: thinking,
    cost_usd: usage.cost ?? null,
  };
}

export const replyOf = (data: any): string | undefined => data.choices?.[0]?.message?.content?.trim() || undefined;

export function extractTopics(text: string): string[] {
  const topics: string[] = [];
  const commonTopics = [
    'algebra', 'geometry', 'calculus', 'physics', 'chemistry', 'biology',
    'trigonometry', 'statistics', 'probability', 'equations', 'functions',
    'derivatives', 'integrals', 'vectors', 'matrices', 'stoichiometry',
    'kinematics', 'thermodynamics', 'electromagnetism', 'optics', 'waves',
    'polynomials', 'logarithms', 'exponentials', 'limits', 'series'
  ];

  const lowerText = text.toLowerCase();
  const foundTopics = new Set<string>();
  
  commonTopics.forEach(topic => {
    if (lowerText.includes(topic)) {
      foundTopics.add(topic.charAt(0).toUpperCase() + topic.slice(1));
    }
  });

  return Array.from(foundTopics).slice(0, 3); // Return max 3 topics
}
