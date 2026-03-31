import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: ['verbose'],
  });

  app.use(helmet());
  app.enableCors({
    origin: true,
    credentials: true,
    optionsSuccessStatus: 200,
  });


  app.useGlobalPipes(new ValidationPipe({ transform: true }));
  const port = process.env.PORT ?? 3001;
  const host = process.env.HOST || '0.0.0.0';

  await app.listen(port, host);
}
bootstrap();
