import { app } from './app';
import { env } from './utils/env';

app.listen(env.PORT, () => {
  console.log(`[Backend] API listening on http://localhost:${env.PORT}`);
});
