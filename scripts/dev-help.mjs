const g = '\x1b[32m', d = '\x1b[2m', r = '\x1b[0m', b = '\x1b[1m';
console.log(`
${b}This repo has two apps. Run each in its own terminal:${r}

  ${g}npm run dev:api${r}     ${d}Express API + BullMQ worker  -> http:
  ${g}npm run dev:web${r}     ${d}Next.js dashboard            -> http:

${b}First time?${r}
  ${g}docker compose up -d${r}      ${d}Postgres + Redis${r}
  ${g}npm run setup${r}             ${d}install both packages${r}
  ${g}npm run prisma:migrate${r}    ${d}create the schema${r}

${b}Handy:${r}
  ${g}npm run smtp:verify${r}                      ${d}check the SMTP senders connect${r}
  ${g}npm run smtp:use -- ethereal --email X${r}   ${d}switch provider${r}
  ${g}npm run loadtest -- --count 1000${r}         ${d}behaviour under load${r}
  ${g}npm run reset:demo -- --yes${r}              ${d}clear mail for a clean demo${r}
`);
