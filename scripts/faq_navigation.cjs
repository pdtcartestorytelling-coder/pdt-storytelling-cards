"use strict";
const puppeteer = require("puppeteer-core");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { execSync } = require("node:child_process");
const root = path.resolve(__dirname, "..");
const mime = {".html":"text/html; charset=utf-8",".css":"text/css",".js":"text/javascript",".svg":"image/svg+xml",".png":"image/png",".webp":"image/webp",".woff2":"font/woff2"};
const server = http.createServer((req,res)=>{
  try {
    const file=path.resolve(root,"."+decodeURIComponent(new URL(req.url,"http://localhost").pathname));
    if(!file.startsWith(root+path.sep)||!fs.statSync(file).isFile()) return res.writeHead(404).end();
    res.writeHead(200,{"Content-Type":mime[path.extname(file)]||"application/octet-stream"});
    fs.createReadStream(file).on("error",()=>res.end()).pipe(res);
  } catch(e){res.writeHead(404).end();}
});
(async()=>{
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  let browser;
  try {
    browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||execSync("which google-chrome || which chromium || which chromium-browser").toString().trim(),headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
    const base="http://127.0.0.1:"+server.address().port+"/";
    const page=await browser.newPage();
    for(const file of ["index.html","home-en.html","home-es.html"]){
      for(const width of [320,390,981,1024,1440]){
        await page.setViewport({width,height:800});
        await page.goto(base+file,{waitUntil:"domcontentloaded"});
        const selector='.nav-links a[href="faq.html"]';
        assert.equal(await page.$$eval(selector,a=>a.length),1,file);
        if(width<=980){
          await page.click(".menu-toggle");
          await page.waitForSelector(selector,{visible:true});
          assert.equal(await page.$eval(".menu-toggle",a=>a.getAttribute("aria-expanded")),"true");
        }
        await page.waitForSelector(selector,{visible:true});
        await page.evaluate(()=>document.fonts.ready);
        const facts=await page.$eval(selector,a=>{
          const r=a.getBoundingClientRect(), panel=a.closest(".nav-panel").getBoundingClientRect();
          return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,panelLeft:panel.left,panelRight:panel.right,w:innerWidth,h:innerHeight};
        });
        assert.ok(facts.left>=0&&facts.right<=width+1&&facts.top>=0&&facts.bottom<=facts.h&&facts.panelLeft>=-1&&facts.panelRight<=width+1,file+" "+width+" "+JSON.stringify(facts));
        if(width===390||width===1440){
          await Promise.all([page.waitForNavigation({waitUntil:"domcontentloaded"}),page.click(selector)]);
          assert.equal(new URL(page.url()).pathname,"/faq.html");
          assert.equal(await page.$$eval("details.pdt-faq-item",a=>a.length),33);
        }
        console.log(file,width,"FAQ OK");
      }
    }
    await page.close();
  }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(err=>{console.error(err);process.exitCode=1;});
