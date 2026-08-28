import express from 'express';

const app = express();
const port = Number(process.env.PORT ?? 4001);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'users' });
});

app.get('/api/users/:id', (req, res) => {
  res.json({ service: 'users', id: req.params.id });
});

app.get('/api/users', (_req, res) => {
  res.json({ service: 'users', items: [{ id: 1 }, { id: 2 }] });
});

app.listen(port, () => {
  console.log(`Users upstream listening on port ${port}`);
});
