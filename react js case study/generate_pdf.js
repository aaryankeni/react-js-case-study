const puppeteer = require('puppeteer');
const path = require('path');

(async () => {
  try {
    const browser = await puppeteer.launch({ headless: 'new' });
    const page = await browser.newPage();
    const filePath = path.resolve('problem_statement.html');
    await page.goto(`file://${filePath}`, { waitUntil: 'networkidle0' });
    await page.pdf({
      path: 'Problem_Statement_Aaryan.pdf',
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true
    });
    await browser.close();
    console.log("PDF generated successfully: Problem_Statement_Aaryan.pdf");
  } catch(e) {
    console.error(e);
    process.exit(1);
  }
})();
