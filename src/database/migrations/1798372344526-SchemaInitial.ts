import { MigrationInterface, QueryRunner } from 'typeorm';

// Schéma créé jusqu'ici par DB_SYNCHRONIZE=true. Sur une base qui a déjà ces tables, ne pas
// l'exécuter : la marquer comme appliquée avec `npm run migration:baseline` (voir le README).
export class SchemaInitial1798372344526 implements MigrationInterface {
  name = 'SchemaInitial1798372344526';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE TABLE "service" (
                "id_service" SERIAL NOT NULL,
                "nom" character varying(100) NOT NULL,
                "description" text,
                CONSTRAINT "UQ_6e4963cec2831cdf5b523c8d07d" UNIQUE ("nom"),
                CONSTRAINT "PK_5b374e5b9f1a01d1cf2555f3b1b" PRIMARY KEY ("id_service")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "utilisateur" (
                "id_utilisateur" SERIAL NOT NULL,
                "nom" character varying(100) NOT NULL,
                "prenom" character varying(100) NOT NULL,
                "email" character varying(255) NOT NULL,
                "role" character varying(20) NOT NULL,
                "mot_de_passe" character varying(255) NOT NULL,
                CONSTRAINT "UQ_e1136325a6b28e2a02b81b2f5e1" UNIQUE ("email"),
                CONSTRAINT "ck_utilisateur_role" CHECK (role IN ('ADMIN', 'TECHNICIAN', 'SUPERVISOR')),
                CONSTRAINT "PK_d719cc17b2e613463e34fbae395" PRIMARY KEY ("id_utilisateur")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "incident" (
                "id_incident" SERIAL NOT NULL,
                "titre" character varying(200) NOT NULL,
                "description" text NOT NULL,
                "priorite" character varying(10) NOT NULL,
                "statut" character varying(15) NOT NULL DEFAULT 'OPEN',
                "date_creation" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "date_resolution" TIMESTAMP WITH TIME ZONE,
                "date_mise_a_jour" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "cree_id" integer NOT NULL,
                "affecte_id" integer,
                "id_service" integer NOT NULL,
                CONSTRAINT "ck_incident_statut" CHECK (statut IN ('OPEN', 'IN_PROGRESS', 'RESOLVED')),
                CONSTRAINT "ck_incident_priorite" CHECK (
                    priorite IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')
                ),
                CONSTRAINT "PK_f73910c6c5aa34d2143fb316cfb" PRIMARY KEY ("id_incident")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "historique" (
                "id_historique" SERIAL NOT NULL,
                "action" character varying(50) NOT NULL,
                "date" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "ancienne_valeur" text,
                "nouvelle_valeur" text,
                "id_incident" integer NOT NULL,
                "change_par_id" integer NOT NULL,
                CONSTRAINT "PK_5579d07b1cc896a2be5f70bc910" PRIMARY KEY ("id_historique")
            )
        `);
    await queryRunner.query(`
            ALTER TABLE "incident"
            ADD CONSTRAINT "FK_7e451efa3a2e568bef5f4de4b13" FOREIGN KEY ("cree_id") REFERENCES "utilisateur"("id_utilisateur") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "incident"
            ADD CONSTRAINT "FK_488cd091bd591cbb465923e3b86" FOREIGN KEY ("affecte_id") REFERENCES "utilisateur"("id_utilisateur") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "incident"
            ADD CONSTRAINT "FK_a35ab817891aa0a3c3e8bd5006f" FOREIGN KEY ("id_service") REFERENCES "service"("id_service") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "historique"
            ADD CONSTRAINT "FK_7d87da790b31bacb5c83e86fbe9" FOREIGN KEY ("id_incident") REFERENCES "incident"("id_incident") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "historique"
            ADD CONSTRAINT "FK_4c6664eb114c2fade5624f868e8" FOREIGN KEY ("change_par_id") REFERENCES "utilisateur"("id_utilisateur") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
  }

  /** Refusé : annuler la migration initiale supprimerait toutes les tables, donc toutes les données. */
  public async down(): Promise<void> {
    throw new Error(
      'La migration initiale ne peut pas être annulée : elle supprimerait toutes les données.',
    );
  }
}
