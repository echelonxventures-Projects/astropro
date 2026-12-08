# AstroPro Load Testing Suite

Comprehensive load testing using **k6** for the AstroPro consultancy platform.

## 📁 Test Structure

```
load-tests/
├── k6-config.js          # Shared configuration, thresholds, utilities
├── main.test.js          # Combined test suite (all scenarios)
├── auth.test.js          # Authentication flows
├── appointments.test.js  # Appointment CRUD operations
├── consultants.test.js   # Consultant search & discovery
├── payments.test.js      # Payment processing & webhooks
├── package.json          # NPM scripts for test execution
└── README.md             # This file
```

## 🚀 Quick Start

### Prerequisites

1. **Install k6**:
   ```bash
   # macOS
   brew install k6
   
   # Linux
   sudo apt-key adv --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
   echo "deb https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
   sudo apt update && sudo apt install k6
   
   # Windows
   choco install k6
   ```

2. **Verify installation**:
   ```bash
   k6 version
   ```

### Run Tests

#### Smoke Tests (Quick Validation)
```bash
# All scenarios - smoke
k6 run --env BASE_URL=https://api.astropro.com main.test.js

# Individual scenarios
k6 run --env BASE_URL=https://api.astropro.com auth.test.js
k6 run --env BASE_URL=https://api.astropro.com appointments.test.js
k6 run --env BASE_URL=https://api.astropro.com consultants.test.js
k6 run --env BASE_URL=https://api.astropro.com payments.test.js
```

#### Load Tests (Sustained Load)
```bash
# All scenarios - load test
k6 run --env BASE_URL=https://api.astropro.com --env STRESS_TEST=true main.test.js

# Individual scenarios
k6 run --env BASE_URL=https://api.astropro.com --env STRESS_TEST=true auth.test.js
k6 run --env BASE_URL=https://api.astropro.com --env STRESS_TEST=true appointments.test.js
```

#### Stress Tests (Breaking Point)
```bash
# Run with higher VUs for longer
k6 run --env BASE_URL=https://api.astropro.com --env STRESS_TEST=true -u 200 -d 10m main.test.js
```

#### Soak Tests (Long Duration)
```bash
# 1-hour sustained load
k6 run --env BASE_URL=https://api.astropro.com --duration 1h main.test.js
```

### Using NPM Scripts
```bash
cd load-tests

# Smoke tests
npm run test:smoke
npm run test:auth
npm run test:appointments
npm run test:consultants
npm run test:payments

# Load tests
npm run test:load
npm run test:auth:load
npm run test:appointments:load
npm run test:consultants:load
npm run test:payments:load

# Validate scripts
npm run validate
```

## 📊 Test Scenarios & Thresholds

### Load Profiles

| Profile | Duration | Max VUs | Purpose |
|---------|----------|---------|---------|
| **Smoke** | ~2 min | 5 | CI/CD validation, quick health check |
| **Load** | ~14 min | 100 | Normal production load simulation |
| **Stress** | ~17 min | 400 | Find breaking point |
| **Spike** | ~1 min | 500 | Sudden traffic surge handling |
| **Soak** | 1+ hour | 50 | Memory leaks, degradation over time |

### Performance Thresholds

| Endpoint Category | p(95) Latency | Error Rate | Min Throughput |
|-------------------|---------------|------------|----------------|
| **Auth** (login/refresh) | < 800ms | < 1% | > 10 req/s |
| **Appointments** (CRUD) | < 600ms | < 1% | > 10 req/s |
| **Consultants** (search/profile) | < 500ms | < 1% | > 10 req/s |
| **Payments** (create/webhook) | < 2000ms | < 5%* | > 5 req/s |

*Payment webhooks have higher threshold due to external gateway latency

### Success Criteria

✅ **Pass**: All thresholds met, error rate < 1%, p(95) within limits  
⚠️ **Warning**: p(99) exceeds threshold but p(95) passes  
❌ **Fail**: Any threshold violated, error rate > 1%

## 🔧 Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `BASE_URL` | Backend API base URL | `https://api.astropro.com` |
| `FRONTEND_URL` | Frontend URL | `https://astropro.com` |
| `STRESS_TEST` | Enable load test stages | `false` |

### Customizing Thresholds

Edit `k6-config.js` to adjust thresholds per your requirements:

```javascript
export const AUTH_THRESHOLDS = {
  ...COMMON_THRESHOLDS,
  'http_req_duration{name:login}': ['p(95)<500'],  // Stricter
  'http_req_duration{name:register}': ['p(95)<800'],
};
```

## 📈 Interpreting Results

### Key Metrics

| Metric | Description | Target |
|--------|-------------|--------|
| `http_req_duration` | Request latency (p50, p90, p95, p99) | p(95) < threshold |
| `http_req_failed` | Failed request rate | < 1% |
| `http_reqs` | Requests per second | > baseline |
| `checks` | Assertion pass rate | > 99% |
| `vus` | Virtual users active | Per stage config |
| `iterations` | Completed test iterations | N/A |

### Sample Output

```
running (2m14.3s), 00/100 VUs, 12450 complete and 0 interrupted iterations
auth_baseline   ✓ [======================================] 20 VUs  2m0s
appointments    ✓ [======================================] 30 VUs  3m0s
consultants     ✓ [======================================] 25 VUs  3m0s
payments        ✓ [======================================] 10 VUs  3m0s
spike           ✓ [======================================] 200 VUs 1m0s

     ✓ checks.......................: 99.87% (12432/12450)
     ✓ http_req_duration............: avg=245ms min=12ms med=198ms max=1890ms p(90)=412ms p(95)=523ms
     ✓ http_req_failed..............: 0.12%  (15/12450)
     ✓ http_reqs....................: 92.3/s

✅ All thresholds passed!
```

## 🎯 CI/CD Integration

### GitHub Actions Example

```yaml
# .github/workflows/load-test.yml
name: Load Test

on:
  schedule:
    - cron: '0 2 * * 1'  # Weekly Monday 2 AM
  workflow_dispatch:
    inputs:
      environment:
        description: 'Target environment'
        required: true
        default: 'staging'
        type: choice
        options: [staging, production]

jobs:
  load-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      
      - name: Install k6
        run: |
          sudo apt-key adv --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
          echo "deb https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
          sudo apt update && sudo apt install k6
      
      - name: Run Load Test
        env:
          BASE_URL: ${{ secrets.API_BASE_URL }}
          K6_WEB_DASHBOARD: true
          K6_WEB_DASHBOARD_EXPORT: report.html
        run: |
          cd load-tests
          k6 run --out json=results.json main.test.js
      
      - name: Upload Report
        uses: actions/upload-artifact@v4
        with:
          name: load-test-report
          path: load-tests/report.html
      
      - name: Check Thresholds
        run: |
          # Parse results.json and fail if thresholds exceeded
          node scripts/check-thresholds.js results.json
```

### k6 Cloud (Optional)

For distributed testing and better visualization:

```bash
# Login to k6 Cloud
k6 login cloud --token YOUR_TOKEN

# Run in cloud
k6 cloud --env BASE_URL=https://api.astropro.com main.test.js
```

## 📋 Baseline Benchmarks

Record baseline performance after each major release:

| Release | Date | Auth p(95) | Appt p(95) | Consultant p(95) | Payment p(95) | Max RPS |
|---------|------|------------|------------|------------------|---------------|---------|
| v1.0.0 | 2026-01-15 | 245ms | 189ms | 156ms | 890ms | 150 |

## ⚡ Auto-Scaling Thresholds

Based on load test results, configure Kubernetes HPA:

```yaml
# kubernetes/hpa-backend.yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: backend-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: backend
  minReplicas: 3
  maxReplicas: 50
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70  # Scale at 70% CPU
  - type: Pods
    pods:
      metric:
        name: http_requests_per_second
      target:
        type: AverageValue
        averageValue: "1000"  # 1000 RPS per pod
  behavior:
    scaleDown:
      stabilizationWindowSeconds: 300
      policies:
      - type: Percent
        value: 10
        periodSeconds: 60
    scaleUp:
      stabilizationWindowSeconds: 60
      policies:
      - type: Percent
        value: 100
        periodSeconds: 30
      - type: Pods
        value: 4
        periodSeconds: 30
      selectPolicy: Max
```

## 🔍 Troubleshooting

### Common Issues

| Issue | Cause | Solution |
|-------|-------|----------|
| `connection refused` | Wrong BASE_URL | Verify API endpoint |
| `401 Unauthorized` | Token expired | Check auth flow in setup() |
| `429 Too Many Requests` | Rate limiting | Reduce VUs or add delays |
| `timeout` | Slow endpoint | Increase timeout in k6 config |
| `setup() failed` | DB not ready | Ensure test DB is seeded |

### Debug Mode

```bash
# Verbose output
k6 run --verbose main.test.js

# Dry run (validate only)
k6 validate main.test.js

# Export detailed results
k6 run --out json=results.json --out influxdb=http://localhost:8086/k6 main.test.js
```

## 📚 Resources

- [k6 Documentation](https://k6.io/docs/)
- [k6 JavaScript API](https://k6.io/docs/javascript-api/)
- [Thresholds Reference](https://k6.io/docs/using-k6/thresholds/)
- [Executors Reference](https://k6.io/docs/using-k6/scenarios/executors/)
- [Results Analysis](https://k6.io/docs/results-analysis/)

## 📝 Adding New Tests

1. Create new test file: `feature.test.js`
2. Import from `k6-config.js`
3. Define `options` with appropriate thresholds
4. Export `setup()`, `default()`, `teardown()`
5. Add npm script to `package.json`
6. Update this README

---

*Last Updated: 2026-12-08*
*Version: 1.0*