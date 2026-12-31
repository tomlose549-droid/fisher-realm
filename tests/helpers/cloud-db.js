import {PGlite} from '@electric-sql/pglite';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {readFile} from 'node:fs/promises';

export async function cloudDatabase(){
  const db=new PGlite({extensions:{pgcrypto}});
  await db.exec('create role anon; create role authenticated;');
  await db.exec(await readFile(new URL('../../cloud/migrations/001_accounts.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../../cloud/migrations/002_social.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../../cloud/migrations/003_bans.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../../cloud/migrations/004_ban_indexes.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../../cloud/migrations/005_searcher_directory.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../../cloud/migrations/006_mobile_first_guest.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../../cloud/migrations/007_gifts.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../../cloud/migrations/008_public_searcher.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../../cloud/migrations/009_profile_cosmetics.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../../cloud/migrations/010_snack_gifts.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../../cloud/migrations/011_cave_fish.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../../cloud/migrations/012_bynoe_fish.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../../cloud/migrations/013_indian_island_fish.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../../cloud/migrations/014_indian_island_five_fish.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../../cloud/migrations/015_island_special_fish.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../../cloud/migrations/016_island_yellow_orange_fish.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../../cloud/migrations/017_island_dark_red_fish.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../../cloud/migrations/018_island_red_fish.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../../cloud/migrations/019_bynoe_river_fish.sql',import.meta.url),'utf8'));
  return {db,async call(action,p={}){return (await db.query('select public.fr_account($1,$2::jsonb) result',[action,JSON.stringify(p)])).rows[0].result;}};
}
