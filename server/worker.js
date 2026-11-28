const Redis = require('ioredis');
const dotenv = require('dotenv');
const { executeCode, resolveProvider } = require('./executors');

dotenv.config();

const redis = new Redis(process.env.REDIS_URL);

redis.on('error', err => {
  console.error('❌ Redis Error:', err);
});

async function processSubmission(submission) {
  let parsed;

  try {
    parsed = JSON.parse(submission);

    const { jobId, roomId, sourceCode, language, input } = parsed;
    console.log(`⚡ Processing ${jobId} (${language}) via ${resolveProvider() || 'unconfigured'}`);

    const result = await executeCode({
      sourceCode,
      language,
      input: input || '',
    });

    const payload = {
      jobId,
      roomId,
      status: result.type,
      output: result.output,
      time: result.time,
      memory: result.memory,
      provider: result.provider,
    };

    await redis.publish('job_results', JSON.stringify(payload));
    console.log(`✅ Finished ${jobId} (${result.type})`);
  } catch (err) {
    console.error('❌ Worker submission error:', err);

    if (parsed?.roomId) {
      await redis.publish(
        'job_results',
        JSON.stringify({
          jobId: parsed.jobId,
          roomId: parsed.roomId,
          status: 'error',
          output: err.message,
        })
      );
    }
  }
}

let workerRunning = false;

async function startWorker() {
  if (workerRunning) return;
  workerRunning = true;

  const provider = resolveProvider();
  console.log(`🚀 Worker Started (execution provider: ${provider || 'NONE - configure .env'})`);

  while (true) {
    try {
      const response = await redis.blpop('submission_queue', 0);

      if (response) {
        const submission = response[1];
        await processSubmission(submission);
      }
    } catch (err) {
      console.error('Worker Loop Error:', err);
      await new Promise(r => setTimeout(r, 1000));
    }
  }
}

if (require.main === module) {
  startWorker();
}

module.exports = {
  startWorker,
  processSubmission,
};
