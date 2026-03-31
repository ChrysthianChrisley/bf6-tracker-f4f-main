import puppeteer, { Browser, LaunchOptions, Page } from 'puppeteer';
import { Injectable, InternalServerErrorException, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { configService } from 'src/config/config.service';

@Injectable()
export class PuppeteerService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(PuppeteerService.name, { timestamp: true });

    private browser: Browser | null = null;
    private launching?: Promise<Browser>;

    async onModuleInit() {
        await this.ensureBrowser();
    }

    async onModuleDestroy() {
        await this.close();
    }


    async ensureBrowser(): Promise<Browser> {
        if (this.browser) return this.browser;
        if (this.launching) return this.launching;

        const isProd = configService.isProduction();

        const launchOptions: LaunchOptions = {
            headless: isProd,
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-gpu',
                '--no-zygote',
                '--single-process',
            ]
        };

        this.launching = puppeteer
            .launch(launchOptions)
            .then((browser) => {
                this.browser = browser;
                this.logger.log('Puppeteer browser launched');

                browser.on('disconnected', () => {
                    this.logger.warn('Puppeteer disconnected — will relaunch on next use');
                    this.browser = null;
                })
                return browser;
            }).catch((err) => {
                this.logger.error(`Falha ao lançar Puppeteer: ${err?.message || err}`);
                throw err;
            }).finally(() => {
                setTimeout(() => (this.launching = undefined), 0);
            })

        return this.launching;
    }

    private async newPage(): Promise<Page> {
        const browser = await this.ensureBrowser();
        const page = await browser.newPage();
        page.setDefaultTimeout(15_000);
        page.setDefaultNavigationTimeout(30_000);
        return page;
    }

    async withPage<T>(fn: (page: Page) => Promise<T>): Promise<T> {
        const page = await this.newPage()

        try {
            if (!page) throw new InternalServerErrorException('Erro ao criar page do Puppeteer');
            return await fn(page);
        } catch (err) {
            this.logger.error(`withPage error: ${(err as Error).message}`);
            throw err;
        } finally {
            try {
                await page?.close();
            } catch { }
        }
    }

    async close() {
        if (this.browser) {
            await this.browser.close();
            this.browser = null;
            this.logger.log('Puppeteer browser closed');
        }
    }
}