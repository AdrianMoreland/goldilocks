"use client"

import * as React from "react"
import { Link, useNavigate } from "react-router-dom"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { z } from "zod"
import { AcceptInviteRequestSchema } from "@goldilocks/shared-types"
import { Logo } from "@/components/logo"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { useAuth } from "@/contexts/auth-context"
import { ApiError } from "@/api/http-client"
import { inviteToken } from "@/lib/invite-link"

const formSchema = z
  .object({ password: AcceptInviteRequestSchema.shape.password, confirm: z.string() })
  .refine((values) => values.password === values.confirm, { message: "The passwords do not match", path: ["confirm"] })

type FormValues = z.infer<typeof formSchema>

function errorMessage(status: number | null | undefined): string {
  if (status === null) return "Can't reach the server. Check your connection, then try again."
  if (status === 429) return "Too many attempts. Wait a minute, then try again."
  if (status === 400) return "That password was not accepted. Choose a stronger one."
  return "The server had a problem. Try again shortly."
}

/** Where an invite email lands: the person chooses a password and is signed in. */
export default function AcceptInvitePage() {
  const { acceptInvite } = useAuth()
  const navigate = useNavigate()
  const [token, setToken] = React.useState(() => inviteToken.get())
  const [error, setError] = React.useState<string | null>(null)
  const [submitting, setSubmitting] = React.useState(false)
  const form = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: { password: "", confirm: "" } })

  const onSubmit = async ({ password }: FormValues) => {
    if (!token) return
    setError(null)
    setSubmitting(true)
    try {
      await acceptInvite(token, password)
      inviteToken.set(null)
      navigate("/", { replace: true })
    } catch (err) {
      const status = err instanceof ApiError ? err.status : undefined
      if (status === 401) {
        inviteToken.set(null)
        setToken(null)
      } else {
        setError(errorMessage(status))
      }
      setSubmitting(false)
    }
  }

  return (
    <div className="bg-background flex min-h-svh flex-col items-center justify-center gap-6 p-6 md:p-10">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <div className="flex flex-col items-center gap-2 self-center">
          <Logo size={56} />
          <div className="text-lg font-semibold">Merrion Gold</div>
        </div>
        <Card>
          <CardHeader className="text-center">
            <CardTitle className="text-xl">{token ? "Choose your password" : "This link cannot be used"}</CardTitle>
            <CardDescription>
              {token
                ? "Set a password for your new staff account. You will be signed in straight away."
                : "The invite link has expired or was already used. If you have set a password, sign in. If not, ask your administrator for help."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {token ? (
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4">
                  {(["password", "confirm"] as const).map((name) => (
                    <FormField
                      key={name}
                      control={form.control}
                      name={name}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>{name === "password" ? "New password" : "Type it again"}</FormLabel>
                          <FormControl>
                            <Input type="password" autoComplete="new-password" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  ))}
                  {error && (
                    <p role="alert" className="text-destructive text-sm">
                      {error}
                    </p>
                  )}
                  <Button type="submit" className="w-full cursor-pointer" disabled={submitting}>
                    {submitting ? "Setting your password…" : "Set password and sign in"}
                  </Button>
                </form>
              </Form>
            ) : (
              <Button asChild variant="outline" className="w-full">
                <Link to="/auth/sign-in">Go to sign in</Link>
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
