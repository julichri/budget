'use strict';
let saveQueue=Promise.resolve(),loadGeneration=0,testMode=false,testDateKey=localStorage.getItem('budgetTestDate')||'',monthKey='',tab='home',filter='Toutes',incomePersonFilter='Tout',expenseSort='day',expenseSearch='',selectedExpenseTags=[],personFilter='Toutes',data=null,client=null,repository=null;
