import { Logo } from '@/components/layout/Logo'

export default function Legal() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Logo />
      <h1 className="mt-8 text-3xl font-extrabold">Términos de uso y privacidad</h1>
      <p className="mt-2 text-sm text-muted">Versión del prototipo académico (TFG UOC). Texto orientativo pendiente de revisión legal.</p>

      <div className="mt-8 space-y-6 leading-relaxed">
        <section>
          <h2 className="text-lg font-bold">Responsabilidad de las pautas</h2>
          <p className="mt-2 text-ink/85">
            FitnessHub es una herramienta de gestión. Las rutinas, planes nutricionales y recomendaciones las define cada
            entrenador/a, que es responsable de su contenido. Consulta a un profesional sanitario ante cualquier lesión,
            patología o duda médica.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-bold">Qué datos tratamos</h2>
          <p className="mt-2 text-ink/85">
            Datos de cuenta (nombre y correo), la valoración inicial que decidas compartir, tus registros de
            entrenamiento, comidas, hábitos y medidas corporales. Las medidas corporales y datos relacionados con la salud
            son categorías especiales según el RGPD y la LOPDGDD, por lo que solo se tratan con tu consentimiento
            explícito, que puedes retirar en cualquier momento.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-bold">Quién puede verlos</h2>
          <p className="mt-2 text-ink/85">
            Solo tú y el entrenador/a con el que tengas un vínculo activo. Al finalizar el vínculo, el entrenador/a pierde
            el acceso a tus datos. El acceso se controla en la base de datos mediante políticas de seguridad a nivel de
            fila, no solo en la interfaz.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-bold">Tus derechos</h2>
          <p className="mt-2 text-ink/85">
            Desde Configuración puedes descargar todos tus datos en formato JSON y eliminar tu cuenta. Al eliminarla se
            borran de forma definitiva tus datos personales y registros.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-bold">Uso saludable</h2>
          <p className="mt-2 text-ink/85">
            Todas las medidas son opcionales y la aplicación no muestra objetivos de peso por defecto. Puedes ocultar las
            calorías en Configuración. Si sientes que el registro te genera ansiedad, habla con tu entrenador/a o con un
            profesional de la salud.
          </p>
        </section>
      </div>
    </div>
  )
}
