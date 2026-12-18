# VLE Compare

**Which model gets the vapor composition right where your column operates?** Compare two sets of binary vapor–liquid equilibrium predictions against the same reference points at constant pressure. Find cases where the vapor is predicted to be richer in one component when the reference shows the opposite.

[Open the worksheet](https://4onv.github.io/vle-compare/) · [Download the offline HTML](https://github.com/4onv/vle-compare/releases/latest/download/index.html) · [Synthetic example](synthetic.csv)

![Synthetic binary mixture showing a reversal at liquid mole fraction 0.72](preview.png)

## See a ranking change

The demo uses invented data and two fictional model names, Atlas and Birch.

1. Open the worksheet. Across all 14 observations, Atlas has the smaller vapor mole fraction RMSE (0.01170 versus 0.01461).
2. Inspect row 11 at x = 0.72. The reference vapor contains 0.707 of this component. Atlas predicts 0.729. Their **y − x** values are −0.013 and +0.009. Even allowing a ±0.005 neutral band, the signs disagree.
3. Set **Min x** to **0.6** and select **Apply**. Over the remaining seven points Birch has the smaller y RMSE (0.00285 versus 0.01560).
4. Switch to **T residual (K)** to see temperature errors separately. Export the paired residuals or print the worksheet.

The example illustrates the effect of choosing a composition window. Choose a relevant window before comparing real models.

## Use your own data

Start with one binary mixture and one **absolute pressure**. Match both predictions to the reference at exactly the same pressure and liquid composition. Choose the same component for x and y throughout. Convert percentages to mole fractions and temperatures to kelvin first.

Select **Import data** and paste a spreadsheet range with headers or open a UTF-8 CSV or TSV. The following two rows are synthetic.

```csv
P_kPa,x,y,T_K,y_Atlas,T_Atlas_K,y_Birch,T_Birch_K
101.325,0.68,0.683,347.1,0.706,347.2,0.687,347.0
101.325,0.72,0.707,347.3,0.729,347.1,0.705,347.3
```

| Columns | Meaning |
| --- | --- |
| P_kPa | Constant absolute pressure in kPa, positive and at most 1,000,000 |
| x, y | Reference liquid and vapor mole fractions, both from 0 to 1 |
| T_K | Reference bubble temperature in kelvin, positive and at most 10,000 |
| y_Name, T_Name_K | Predicted vapor fraction and bubble temperature at the row's x and pressure. Supply two pairs. |

Replace Atlas and Birch with distinct model names. Use up to 20 ASCII letters, digits, underscores or hyphens, starting with a letter. Use plain decimals with up to nine decimal places. No quoted fields, blanks, exponents, thousands separators or missing predictions. Limits are 1,000 data rows and 250 kB. Importing a new table resets the range and band.

Processing stays in the browser. For offline work download the **release** HTML, or keep the repository's `index.html` and `vle.js` together. No package installation required.

## Run a repeatable check

Use Node.js 22 or 24 with [vle.js and synthetic.csv](https://github.com/4onv/vle-compare/releases/latest) in the same directory.

```sh
node vle.js synthetic.csv > report.json      # exit 1, expected reversal
node vle.js synthetic.csv 0 0.4 0.005       # exit 0
node --test                                 # from a checkout
```

Usage is `node vle.js FILE [MIN_X MAX_X [BAND]]`. Defaults are 0, 1 and 0.005. Exit **1** means at least one reversal for either model. Exit **0** means no detected reversal, even if all points are unresolved. Exit **2** means a file or input error on stderr. Inspect `scores` for coverage and per-model errors and `rows` for point-level evidence. CSV export always covers both models and every point inside the applied window. **Reversals only** filters the onscreen table.

## Method and limits

For each property separately, error is prediction minus reference. Bias is mean signed error. RMSE is the square root of mean squared error. The JSON also reports mean absolute error. Every included observation has equal weight, including repeated x values. The band has no effect on these metrics. Temperature differences stay in K and composition differences stay in mole fraction units.

For direction, compute y − x for the reference and each model. Values with magnitude at or below the band are unresolved. An unresolved reference takes precedence. Otherwise a model inside the band is counted separately. Two resolved opposite signs constitute a reversal. Differences use integer billionths before conversion to floating point for summary statistics.

Choose the band as a screening threshold. It has no statistical coverage guarantee. The worksheet cannot verify component identity, evaluate an equation of state, interpolate missing predictions, locate an azeotrope or establish thermodynamic consistency. Check the source measurements, model domain and phase assumptions before using a result.

[Research notes](docs/research-2026-12-17.md) · [MIT license](LICENSE)
