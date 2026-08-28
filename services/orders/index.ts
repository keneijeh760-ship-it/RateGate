import express from 'express';

const app = express();
const port = Number(process.env.PORT ?? 4002);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'orders' });
});

app.get('/api/orders/:id', (req, res) => {
  res.json({ service: 'orders', id: req.params.id });
});

app.get('/api/orders', (_req, res) => {
  res.json({ service: 'orders', items: [{ id: 101 }, { id: 102 }] });
});

app.listen(port, () => {
  console.log(`Orders upstream listening on port ${port}`);
});
