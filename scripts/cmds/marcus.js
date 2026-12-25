// Node 18+ : fetch est natif, pas besoin de node-fetch

const API_URL = 'https://api.openai.com/v1/chat/completions';
const API_KEY = 'hg-sonic-GB0L5jLLHxgySzCRgqqnc0dJEhWObxxE690PuRpOY5M';

async function appelerMarcus() {
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${API_KEY}`
    },
    body: JSON.stringify({
      model: 'marcus-1.0',
      messages: [
        { role: 'system', content: 'You are Marcus, a helpful AI assistant.' },
        { role: 'user', content: 'Bonjour Marcus, peux-tu me dire la météo actuelle à Paris ?' }
      ],
      max_tokens: 200,
      temperature: 0.7
    })
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Erreur API (${response.status}) : ${err}`);
  }

  const data = await response.json();
  const contenu = data.choices?.[0]?.message?.content;
  console.log('Réponse de Marcus :', contenu ?? data);
}

appelerMarcus().catch(console.error);
