// Accessibility Audit Test Suite for AstroPro
// WCAG 2.1 AA Compliance Testing using Playwright + axe-core
// Run with: npx playwright test accessibility/a11y-audit.test.js

import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import fs from 'fs';
import path from 'path';
import config from './audit.config.js';

const { testConfig, thresholds, reporting, browser } = config;

// Ensure report directory exists
const reportDir = reporting.outputDir;
if (!fs.existsSync(reportDir)) {
  fs.mkdirSync(reportDir, { recursive: true });
}

// Generate timestamp for report files
const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const reportPrefix = `a11y-report-${timestamp}`;

// Helper: Run axe scan on page
async function runAxeScan(page, context = {}) {
  const results = await new AxeBuilder({ page })
    .withTags(testConfig.axeConfig.tags)
    .disableRules(Object.keys(testConfig.axeConfig.rules).filter(
      rule => testConfig.axeConfig.rules[rule].enabled === false
    ))
    .analyze();

  return {
    ...results,
    url: page.url(),
    timestamp: new Date().toISOString(),
    viewport: context.viewport,
    userState: context.userState,
  };
}

// Helper: Check violations against thresholds
function checkThresholds(violations) {
  const counts = {
    critical: 0,
    serious: 0,
    moderate: 0,
    minor: 0,
    total: violations.length,
  };

  const ruleViolations = {};

  for (const violation of violations) {
    counts[violation.impact]++;

    if (!ruleViolations[violation.id]) {
      ruleViolations[violation.id] = {
        count: 0,
        impact: violation.impact,
        description: violation.description,
        help: violation.help,
        helpUrl: violation.helpUrl,
        nodes: [],
      };
    }
    ruleViolations[violation.id].count++;
    ruleViolations[violation.id].nodes.push(...violation.nodes);
  }

  // Check against thresholds
  const thresholdFailures = [];

  if (counts.critical > thresholds.critical) {
    thresholdFailures.push(`Critical violations: ${counts.critical} (max: ${thresholds.critical})`);
  }
  if (counts.serious > thresholds.serious) {
    thresholdFailures.push(`Serious violations: ${counts.serious} (max: ${thresholds.serious})`);
  }
  if (counts.moderate > thresholds.moderate) {
    thresholdFailures.push(`Moderate violations: ${counts.moderate} (max: ${thresholds.moderate})`);
  }
  if (counts.minor > thresholds.minor) {
    thresholdFailures.push(`Minor violations: ${counts.minor} (max: ${thresholds.minor})`);
  }
  if (counts.total > thresholds.total) {
    thresholdFailures.push(`Total violations: ${counts.total} (max: ${thresholds.total})`);
  }

  // Check specific rule thresholds
  for (const [ruleId, ruleConfig] of Object.entries(thresholds)) {
    if (typeof ruleConfig === 'object' && ruleConfig.max !== undefined) {
      const ruleViolation = ruleViolations[ruleId];
      if (ruleViolation && ruleViolation.count > ruleConfig.max) {
        thresholdFailures.push(`${ruleId}: ${ruleViolation.count} violations (max: ${ruleConfig.max})`);
      }
    }
  }

  return {
    passed: thresholdFailures.length === 0,
    counts,
    ruleViolations,
    thresholdFailures,
  };
}

// Helper: Generate HTML report
function generateHtmlReport(results, summary) {
  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AstroPro Accessibility Audit Report</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 20px; background: #f5f5f5; }
    .container { max-width: 1200px; margin: 0 auto; background: white; padding: 30px; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
    h1 { color: #1a1a2e; border-bottom: 3px solid #4f46e5; padding-bottom: 10px; }
    .summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px; margin: 20px 0; }
    .metric { background: #f8fafc; padding: 20px; border-radius: 8px; border-left: 4px solid #4f46e5; }
    .metric.pass { border-left-color: #10b981; }
    .metric.fail { border-left-color: #ef4444; }
    .metric h3 { margin: 0 0 10px; font-size: 14px; color: #64748b; text-transform: uppercase; }
    .metric .value { font-size: 32px; font-weight: bold; color: #1e293b; }
    .passed { color: #10b981; }
    .failed { color: #ef4444; }
    table { width: 100%; border-collapse: collapse; margin-top: 20px; }
    th, td { padding: 12px; text-align: left; border-bottom: 1px solid #e2e8f0; }
    th { background: #f1f5f9; font-weight: 600; color: #334155; }
    .impact-critical { background: #fef2f2; }
    .impact-serious { background: #fff7ed; }
    .impact-moderate { background: #fffbeb; }
    .impact-minor { background: #f0fdf4; }
    .violation-nodes { font-family: monospace; font-size: 12px; color: #64748b; max-width: 400px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .passed-badge { background: #dcfce7; color: #166534; padding: 4px 12px; border-radius: 9999px; font-size: 12px; font-weight: 600; }
    .failed-badge { background: #fee2e2; color: #991b1b; padding: 4px 12px; border-radius: 9999px; font-size: 12px; font-weight: 600; }
    .details { margin-top: 30px; }
    .page-section { margin-bottom: 30px; }
    .page-header { background: #f8fafc; padding: 15px; border-radius: 8px; margin-bottom: 15px; }
  </style>
</head>
<body>
  <div class="container">
    <h1>🧪 AstroPro Accessibility Audit Report</h1>
    <p>Generated: ${new Date().toLocaleString()}</p>
    <p>WCAG Version: 2.1 Level AA</p>

    <div class="summary">
      <div class="metric ${summary.overallPassed ? 'pass' : 'fail'}">
        <h3>Overall Status</h3>
        <div class="value">${summary.overallPassed ? '✅ PASSED' : '❌ FAILED'}</div>
      </div>
      <div class="metric">
        <h3>Pages Tested</h3>
        <div class="value">${summary.pagesTested}</div>
      </div>
      <div class="metric">
        <h3>Total Violations</h3>
        <div class="value">${summary.totalViolations}</div>
      </div>
      <div class="metric">
        <h3>Critical + Serious</h3>
        <div class="value">${summary.criticalSerious}</div>
      </div>
    </div>

    <h2>Threshold Failures</h2>
    ${summary.thresholdFailures.length > 0 ? `
      <ul style="color: #ef4444;">
        ${summary.thresholdFailures.map(f => `<li>${f}</li>`).join('')}
      </ul>
    ` : '<p class="passed">✅ All thresholds passed</p>'}

    <h2>Violations by Impact</h2>
    <table>
      <thead>
        <tr>
          <th>Impact</th>
          <th>Count</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        <tr class="impact-critical">
          <td>Critical</td>
          <td>${summary.totalCounts.critical}</td>
          <td>${summary.totalCounts.critical > 0 ? '<span class="failed-badge">FAIL</span>' : '<span class="passed-badge">PASS</span>'}</td>
        </tr>
        <tr class="impact-serious">
          <td>Serious</td>
          <td>${summary.totalCounts.serious}</td>
          <td>${summary.totalCounts.serious > 0 ? '<span class="failed-badge">FAIL</span>' : '<span class="passed-badge">PASS</span>'}</td>
        </tr>
        <tr class="impact-moderate">
          <td>Moderate</td>
          <td>${summary.totalCounts.moderate}</td>
          <td>${summary.totalCounts.moderate > thresholds.moderate ? '<span class="failed-badge">FAIL</span>' : '<span class="passed-badge">PASS</span>'}</td>
        </tr>
        <tr class="impact-minor">
          <td>Minor</td>
          <td>${summary.totalCounts.minor}</td>
          <td>${summary.totalCounts.minor > thresholds.minor ? '<span class="failed-badge">FAIL</span>' : '<span class="passed-badge">PASS</span>'}</td>
        </tr>
      </tbody>
    </table>

    <div class="details">
      <h2>Page Details</h2>
      ${results.map(r => `
        <div class="page-section">
          <div class="page-header">
            <h3>${r.name} (${r.viewport}) - ${r.userState}</h3>
            <p>URL: ${r.url}</p>
            <p>Status: <span class="${r.passed ? 'passed' : 'failed'}">${r.passed ? '✅ PASSED' : '❌ FAILED'}</span></p>
            ${r.thresholdFailures.length > 0 ? `
              <p style="color: #ef4444;">
                ${r.thresholdFailures.map(f => `<span>${f}</span>`).join('; ')}
              </p>
            ` : ''}
          </div>
          ${Object.keys(r.ruleViolations).length > 0 ? `
            <table>
              <thead>
                <tr>
                  <th>Rule</th>
                  <th>Impact</th>
                  <th>Count</th>
                  <th>Description</th>
                  <th>Affected Elements</th>
                  <th>Help</th>
                </tr>
              </thead>
              <tbody>
                ${Object.entries(r.ruleViolations).map(([ruleId, rv]) => `
                  <tr class="impact-${rv.impact}">
                    <td><strong>${ruleId}</strong></td>
                    <td>${rv.impact}</td>
                    <td>${rv.count}</td>
                    <td>${rv.description}</td>
                    <td class="violation-nodes">${rv.nodes.slice(0, 3).map(n => n.html).join(' | ')}</td>
                    <td><a href="${rv.helpUrl}" target="_blank">${rv.help}</a></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          ` : '<p class="passed">✅ No violations found</p>'}
        </div>
      `).join('')}
    </div>

    <hr style="margin: 40px 0;">
    <p style="color: #64748b; font-size: 14px;">
      Report generated by AstroPro Accessibility Audit Suite |
      Powered by axe-core & Playwright |
      WCAG 2.1 AA Compliance
    </p>
  </div>
</body>
</html>`;

  return html;
}

// Main test suite
test.describe.configure({ retries: 0 });

for (const viewport of testConfig.viewports) {
  for (const userState of testConfig.userStates) {
    for (const pageConfig of testConfig.urls) {
      const pageName = pageConfig.name;
      const pagePath = pageConfig.params
        ? pageConfig.path.replace(/\[([^\]]+)\]/g, (_, key) => pageConfig.params[key])
        : pageConfig.path;

      test(`${pageName} - ${viewport.name} - ${userState.name}`, async ({ page, baseURL }) => {
        // Set viewport
        await page.setViewportSize({ width: viewport.width, height: viewport.height });

        // Apply user state (cookies, auth)
        if (userState.cookies.length > 0) {
          // In real test, set auth cookies/tokens here
          // await page.context().addCookies([...]);
        }

        // Navigate to page
        const url = `${baseURL || 'http://localhost:3000'}${pagePath}`;
        await page.goto(url, { waitUntil: 'networkidle', timeout: browser.timeout });

        // Wait for dynamic content
        await page.waitForLoadState('domcontentloaded');
        await page.waitForTimeout(500); // Allow animations/transitions

        // Run axe scan
        const results = await runAxeScan(page, { viewport: viewport.name, userState: userState.name });

        // Check thresholds
        const thresholdCheck = checkThresholds(results.violations);

        // Save JSON results
        const jsonPath = path.join(reportDir, `${reportPrefix}-${pageName}-${viewport.name}-${userState.name}.json`);
        fs.writeFileSync(jsonPath, JSON.stringify({
          ...results,
          thresholdCheck,
        }, null, 2));

        // Assert based on thresholds
        if (!thresholdCheck.passed) {
          console.log(`❌ ${pageName} (${viewport.name}, ${userState.name}) FAILED:`);
          thresholdCheck.thresholdFailures.forEach(f => console.log(`  - ${f}`));
        } else {
          console.log(`✅ ${pageName} (${viewport.name}, ${userState.name}) PASSED`);
        }

        // Store results for summary report
        test.info().attach(`a11y-results-${pageName}-${viewport.name}-${userState.name}`, {
          body: JSON.stringify({
            name: pageName,
            url,
            viewport: viewport.name,
            userState: userState.name,
            passed: thresholdCheck.passed,
            violations: results.violations,
            counts: thresholdCheck.counts,
            ruleViolations: thresholdCheck.ruleViolations,
            thresholdFailures: thresholdCheck.thresholdFailures,
          }, null, 2),
          contentType: 'application/json',
        });

        // Soft assertion - collect failures for summary
        expect(thresholdCheck.passed,
          `Accessibility violations found: ${thresholdCheck.thresholdFailures.join(', ')}`
        ).toBeTruthy();
      });
    }
  }
}

// Summary test - runs after all tests to generate consolidated report
test('Generate Consolidated Accessibility Report', async ({ }, testInfo) => {
  // This runs after all tests - we'll generate the report from attachments
  // In practice, this would be a separate script that processes all JSON reports

  const projectDir = testInfo.project?.testDir || process.cwd();
  const reportFiles = fs.readdirSync(reportDir)
    .filter(f => f.startsWith(reportPrefix) && f.endsWith('.json'))
    .map(f => path.join(reportDir, f));

  if (reportFiles.length === 0) {
    console.log('No individual reports found to consolidate');
    return;
  }

  const allResults = [];
  let totalViolations = 0;
  const totalCounts = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  const allThresholdFailures = [];

  for (const file of reportFiles) {
    const data = JSON.parse(fs.readFileSync(file, 'utf-8'));
    allResults.push(data);
    totalViolations += data.violations.length;
    totalCounts.critical += data.thresholdCheck.counts.critical;
    totalCounts.serious += data.thresholdCheck.counts.serious;
    totalCounts.moderate += data.thresholdCheck.counts.moderate;
    totalCounts.minor += data.thresholdCheck.counts.minor;
    allThresholdFailures.push(...data.thresholdCheck.thresholdFailures);
  }

  const summary = {
    overallPassed: allThresholdFailures.length === 0,
    pagesTested: allResults.length,
    totalViolations,
    criticalSerious: totalCounts.critical + totalCounts.serious,
    totalCounts,
    thresholdFailures: [...new Set(allThresholdFailures)], // Deduplicate
  };

  // Generate HTML report
  const htmlReport = generateHtmlReport(allResults, summary);
  const htmlPath = path.join(reportDir, `${reportPrefix}-consolidated.html`);
  fs.writeFileSync(htmlPath, htmlReport);

  // Generate JUnit XML for CI
  if (reporting.formats.includes('junit')) {
    const junitXml = generateJUnitXml(allResults, summary);
    const junitPath = path.join(reportDir, `${reportPrefix}-junit.xml`);
    fs.writeFileSync(junitPath, junitXml);
  }

  console.log(`\n📊 Consolidated Report Generated:`);
  console.log(`   HTML: ${htmlPath}`);
  console.log(`   Overall: ${summary.overallPassed ? '✅ PASSED' : '❌ FAILED'}`);
  console.log(`   Pages Tested: ${summary.pagesTested}`);
  console.log(`   Total Violations: ${summary.totalViolations}`);
  console.log(`   Critical + Serious: ${summary.criticalSerious}`);

  if (!summary.overallPassed) {
    console.log(`\n⚠️ Threshold Failures:`);
    summary.thresholdFailures.forEach(f => console.log(`   - ${f}`));
  }

  // Attach consolidated report to test results
  testInfo.attach('consolidated-a11y-report', {
    body: htmlReport,
    contentType: 'text/html',
  });
});

// Helper: Generate JUnit XML
function generateJUnitXml(results, summary) {
  const testCases = results.map(r => {
    const failureCount = r.thresholdCheck.thresholdFailures.length;
    return `
    <testcase name="${r.name} (${r.viewport}, ${r.userState})" classname="a11y.audit" time="0">
      ${failureCount > 0 ? `
      <failure message="Accessibility thresholds failed">
        ${r.thresholdCheck.thresholdFailures.join('; ')}
      </failure>` : ''}
    </testcase>`;
  }).join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<testsuite name="Accessibility Audit" tests="${results.length}" failures="${summary.thresholdFailures.length}" time="0">
  <properties>
    <property name="wcag.version" value="2.1"/>
    <property name="wcag.level" value="AA"/>
    <property name="tool" value="axe-core + Playwright"/>
    <property name="timestamp" value="${new Date().toISOString()}"/>
  </properties>
  ${testCases}
</testsuite>`;
}