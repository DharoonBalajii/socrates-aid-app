import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { extractTopics, OPENROUTER, replyOf, tutorRequest, usageOf } from '../_shared/tutor.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { message, imageUrl, chatId, documentUrl, documentName } = await req.json();
    
    // Create Supabase client for database operations
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // Get user from JWT token
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      throw new Error('No authorization header');
    }

    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token);
    
    if (authError || !user) {
      console.error('Auth error:', authError);
      throw new Error('Unauthorized');
    }
    
    console.log('User authenticated:', user.id);

    // Get chat history
    const { data: chatMessages } = await supabaseAdmin
      .from('messages')
      .select('*')
      .eq('chat_id', chatId)
      .eq('user_id', user.id)
      .order('created_at', { ascending: true });

    // Get user's profile
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('full_name, email')
      .eq('id', user.id)
      .single();

    // Get user's subject notes
    const { data: subjects } = await supabaseAdmin
      .from('subjects')
      .select('id, name, subject_notes(*)')
      .eq('user_id', user.id);

    // Get teacher-uploaded resources for relevant subjects
    const subjectNames = (subjects ?? []).map((subject: any) => subject.name);

    // document_url holds the whole file, so it is left out
    const { data: teacherResources, error: resourcesError } = await supabaseAdmin
      .from('teacher_resources')
      .select('title, subject, description, document_name')
      .in('subject', subjectNames);

    if (resourcesError) {
      console.error('Could not load teacher resources:', resourcesError);
    }

    const OPENROUTER_API_KEY = Deno.env.get('OPENROUTER_API_KEY');
    if (!OPENROUTER_API_KEY) {
      throw new Error('OPENROUTER_API_KEY not configured');
    }

    const tutorResponse = await fetch(
      OPENROUTER,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
        },
        body: JSON.stringify(tutorRequest({
          message,
          imageUrl,
          documentName,
          history: chatMessages ?? [],
          resources: teacherResources ?? [],
          subjects: subjects ?? [],
        })),
      }
    );

    if (!tutorResponse.ok) {
      const errorText = await tutorResponse.text();
      console.error('OpenRouter error:', tutorResponse.status, errorText);
      throw new Error(`OpenRouter failed: ${tutorResponse.status}`);
    }

    const tutorData = await tutorResponse.json();

    // Record what this reply used, before anything below can fail: it is billed either way.
    const usage = usageOf(tutorData);
    if (usage) {
      const { error: usageError } = await supabaseAdmin
        .from('tutor_usage')
        .insert({ user_id: user.id, chat_id: chatId, ...usage });
      if (usageError) console.error('Could not record token usage:', usageError);
    } else {
      console.error('OpenRouter sent no token counts');
    }

    const aiResponse = replyOf(tutorData);
    if (!aiResponse) {
      throw new Error('OpenRouter sent no answer');
    }

    // Save AI response to database
    await supabaseAdmin
      .from('messages')
      .insert({
        chat_id: chatId,
        user_id: user.id,
        role: 'assistant',
        content: aiResponse,
        document_url: documentUrl || null,
        document_name: documentName || null,
      });

    // Update chat title if it's still "New Chat"
    const { data: chat } = await supabaseAdmin
      .from('chats')
      .select('title')
      .eq('id', chatId)
      .single();

    if (chat?.title === 'New Chat') {
      const titleSummary = message.slice(0, 50) + (message.length > 50 ? '...' : '');
      await supabaseAdmin
        .from('chats')
        .update({ title: titleSummary })
        .eq('id', chatId);
    }

    // Track common struggles for teacher dashboard
    const topicKeywords = extractTopics(message + ' ' + aiResponse);
    if (topicKeywords.length > 0) {
      for (const topic of topicKeywords) {
        // Log individual student query with name
        await supabaseAdmin
          .from('student_query_log')
          .insert({
            student_id: user.id,
            student_name: profile?.full_name || profile?.email || 'Unknown Student',
            topic: topic,
            question: message.slice(0, 200)
          });

        // Update aggregate struggles table
        const { data: existingStruggle } = await supabaseAdmin
          .from('student_struggles')
          .select('*')
          .eq('topic', topic)
          .maybeSingle();

        if (existingStruggle) {
          await supabaseAdmin
            .from('student_struggles')
            .update({
              student_count: existingStruggle.student_count + 1,
              last_asked: new Date().toISOString(),
              question_summary: message.slice(0, 100),
            })
            .eq('id', existingStruggle.id);
        } else {
          await supabaseAdmin
            .from('student_struggles')
            .insert({
              topic: topic,
              question_summary: message.slice(0, 100),
              student_count: 1,
            });
        }
      }
    }

    return new Response(
      JSON.stringify({ response: aiResponse }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in socrates-chat:', error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
