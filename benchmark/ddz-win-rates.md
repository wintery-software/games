# Dou dizhu: win rates

Written by `npm run benchmark`. Each level against each other over 300 deals (100 against unbeatable, the search), each deal played twice: once with one level as the landlord and the other as both farmers, once the other way round; the bidding by the plain robot, so both get the same hands. Each cell is the share of the games the row's side won against the column's.

| | easy | normal | insane | unbeatable |
|---|---:|---:|---:|---:|
| **easy** | — | 1.7% | 2.0% | 1.5% |
| **normal** | 98.3% | — | 41.3% | 27.0% |
| **insane** | 98.0% | 58.7% | — | 43.0% |
| **unbeatable** | 98.5% | 73.0% | 57.0% | — |
