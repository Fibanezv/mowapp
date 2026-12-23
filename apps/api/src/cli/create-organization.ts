/**
 * Crea una empresa y su propietario. No hay registro público: es la única forma de dar de alta una.
 * Uso: npm run org:create
 */
import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline';
import { memberInput, organizationInput } from '@mowapp/shared';
import { ZodError } from 'zod';
import { hashPassword, temporaryPassword } from '../common/passwords.js';
import { createPrisma } from '../common/prisma.service.js';

const reason = (error: unknown) =>
  error instanceof ZodError
    ? error.issues.map((i) => i.message).join('. ')
    : error instanceof Error
      ? error.message
      : String(error);

const db = createPrisma();
const prompt = createInterface({ input: stdin });
const answers = prompt[Symbol.asyncIterator]();
async function ask(question: string): Promise<string> {
  stdout.write(question);
  const answer = await answers.next();
  return answer.done ? '' : answer.value;
}

try {
  const organization = organizationInput.shape.name.parse(await ask('Nombre de la empresa: '));
  const owner = memberInput.parse({
    name: await ask('Nombre del propietario: '),
    email: await ask('Correo del propietario: '),
    role: 'owner',
  });
  if (await db.user.findUnique({ where: { email: owner.email } }))
    throw new Error('Ese correo ya tiene cuenta');
  const password = temporaryPassword();
  await db.organization.create({
    data: {
      name: organization,
      memberships: {
        create: {
          role: owner.role,
          user: {
            create: {
              name: owner.name,
              email: owner.email,
              passwordHash: await hashPassword(password),
              forcePasswordChange: true,
            },
          },
        },
      },
    },
  });
  console.log(`\nEmpresa creada. Contraseña temporal: ${password}\nAl entrar pedirá cambiarla.`);
} catch (error) {
  console.error(`\nNo se ha creado: ${reason(error)}`);
  process.exitCode = 1;
} finally {
  prompt.close();
  await db.$disconnect();
}
