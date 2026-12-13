import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import EmbeddedPostgres from "embedded-postgres";
import { Pool } from "pg";
import { migrate } from "../../scripts/migrate.mjs";

const root = await mkdtemp(join(tmpdir(), "directapply-knowledge-schema-")), password = randomBytes(32).toString("hex");
const db = new EmbeddedPostgres({ databaseDir: join(root, "pgdata"), port: 55460, user: "postgres", password, persistent: false, authMethod: "scram-sha-256", autoRehydrateSymlinks: true, postgresFlags: ["-h", "127.0.0.1"], initdbFlags: ["--encoding=UTF8"], onLog: () => {} });
let pool;
try {
  await db.initialise(); await db.start();
  pool = new Pool({ host: "127.0.0.1", port: 55460, user: "postgres", password, database: "postgres" });
  await migrate(pool);
  const schemas = ["public", "directapply_auth", "directapply_queue"];
  const { rows: tables } = await pool.query(`select c.oid, n.nspname as schema, c.relname as name, c.relkind, c.relrowsecurity as row_security, obj_description(c.oid) as comment
    from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname=any($1) and c.relkind in ('r','p','v','m') order by n.nspname,c.relname`, [schemas]);
  for (const table of tables) {
    table.columns = (await pool.query(`select a.attname as name,format_type(a.atttypid,a.atttypmod) as type,not a.attnotnull as nullable,pg_get_expr(d.adbin,d.adrelid) as default_value,col_description(a.attrelid,a.attnum) as comment
      from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum where a.attrelid=$1 and a.attnum>0 and not a.attisdropped order by a.attnum`, [table.oid])).rows;
    table.constraints = (await pool.query(`select conname as name,contype as type,convalidated as validated,pg_get_constraintdef(oid) as definition from pg_constraint where conrelid=$1 order by conname`, [table.oid])).rows;
    table.indexes = (await pool.query(`select indexname as name,indexdef as definition from pg_indexes where schemaname=$1 and tablename=$2 order by indexname`, [table.schema, table.name])).rows;
    table.triggers = (await pool.query(`select tgname as name,pg_get_triggerdef(oid) as definition from pg_trigger where tgrelid=$1 and not tgisinternal order by tgname`, [table.oid])).rows;
    table.policies = (await pool.query(`select policyname,roles,cmd,qual,with_check from pg_policies where schemaname=$1 and tablename=$2`, [table.schema, table.name])).rows;
    if (["v", "m"].includes(table.relkind)) table.view_definition = (await pool.query("select pg_get_viewdef($1::oid,true) as definition", [table.oid])).rows[0].definition;
    delete table.oid;
  }
  const foreignKeys = (await pool.query(`select ns.nspname as source_schema,src.relname as source_table,nt.nspname as target_schema,tgt.relname as target_table,c.conname as name,pg_get_constraintdef(c.oid) as definition,
    array(select a.attname::text from unnest(c.conkey) with ordinality k(num,ord) join pg_attribute a on a.attrelid=c.conrelid and a.attnum=k.num order by ord) as source_columns,
    array(select a.attname::text from unnest(c.confkey) with ordinality k(num,ord) join pg_attribute a on a.attrelid=c.confrelid and a.attnum=k.num order by ord) as target_columns
    from pg_constraint c join pg_class src on src.oid=c.conrelid join pg_namespace ns on ns.oid=src.relnamespace join pg_class tgt on tgt.oid=c.confrelid join pg_namespace nt on nt.oid=tgt.relnamespace where c.contype='f' and ns.nspname=any($1) order by ns.nspname,src.relname,c.conname`, [schemas])).rows;
  const functions = (await pool.query(`select n.nspname as schema,p.proname as name,pg_get_function_identity_arguments(p.oid) as arguments,pg_get_function_result(p.oid) as result,pg_get_functiondef(p.oid) as definition from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname=any($1) and p.prokind='f' and not exists(select 1 from pg_depend d where d.objid=p.oid and d.deptype='e') order by n.nspname,p.proname`, [schemas])).rows;
  const migrations = (await pool.query("select version from directapply_auth.schema_migrations order by version")).rows;
  const extensions = (await pool.query("select extname,extversion from pg_extension order by extname")).rows;
  const roles = (await pool.query("select rolname,rolcanlogin,rolsuper,rolcreatedb,rolcreaterole from pg_roles where rolname like 'directapply%' order by rolname")).rows;
  const result = { generated_at: new Date().toISOString(), mode: "Schema-only introspection after running actual migrations in a disposable PostgreSQL database; no production/customer rows exported", version: (await pool.query("show server_version")).rows[0].server_version, tables, foreign_keys: foreignKeys, functions, migrations, extensions, roles };
  await mkdir("PROJECT_KNOWLEDGE/DATABASE-REFERENCE", { recursive: true });
  await writeFile("PROJECT_KNOWLEDGE/DATABASE-REFERENCE/schema.json", JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ tables: tables.filter((t) => ["r", "p"].includes(t.relkind)).length, views: tables.filter((t) => ["v", "m"].includes(t.relkind)).length, foreign_keys: foreignKeys.length, functions: functions.length, migrations: migrations.length, postgres: result.version }));
} finally { await pool?.end(); await db.stop().catch(() => {}); }

