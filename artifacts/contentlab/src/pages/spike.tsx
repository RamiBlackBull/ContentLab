import { useState } from "react";
import {
  Button,
  Input,
  TextArea,
  Card,
  CardHeader,
  CardContent,
  CardFooter,
  CardTitle,
  CardDescription,
  Chip,
  Separator,
  Switch,
  SwitchControl,
  SwitchThumb,
  SwitchContent,
  Checkbox,
  CheckboxControl,
  CheckboxIndicator,
  CheckboxContent,
  Avatar,
  AvatarFallback,
  Skeleton,
  Spinner,
  Kbd,
  Code,
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationPrevious,
  PaginationNext,
  ProgressBar,
  ProgressBarTrack,
  ProgressBarFill,
} from "@heroui/react";

export default function Spike() {
  const [progress, setProgress] = useState(60);
  const [dark, setDark] = useState(() => {
    if (typeof window === "undefined") return false;
    return new URLSearchParams(window.location.search).get("dark") === "1";
  });

  return (
    <div className={`spike-theme ${dark ? "dark" : ""}`}>
      <div className="p-4 md:p-8">
        <div className="mx-auto max-w-4xl space-y-6">
          <header className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-2xl md:text-3xl font-bold">
                ContentLab by BlackBull
              </h1>
              <p className="text-sm" style={{ color: "var(--muted)" }}>
                Hero UI v3 spike, BlackBull theme preview. This page is built
                with Hero UI v3 components only.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Switch isSelected={dark} onChange={setDark}>
                <SwitchControl>
                  <SwitchThumb />
                </SwitchControl>
                <SwitchContent>Dark</SwitchContent>
              </Switch>
            </div>
          </header>

          <Card>
            <CardHeader>
              <CardTitle>Buttons</CardTitle>
              <CardDescription>
                Seven Hero UI v3 button variants, Primary uses BlackBull black
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button variant="primary">Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="tertiary">Tertiary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="danger">Danger</Button>
              <Button variant="danger-soft">Danger-soft</Button>
              <Button isDisabled>Disabled</Button>
              <Button size="sm" variant="primary">
                Small
              </Button>
              <Button size="lg" variant="primary">
                Large
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Inputs &amp; controls</CardTitle>
              <CardDescription>
                Text input, textarea, switch, checkbox
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <Input placeholder="you@example.com" />
              <Input placeholder="••••••••" type="password" />
              <TextArea
                placeholder="Tell us about your business..."
                className="md:col-span-2"
              />
              <div className="flex flex-col gap-3 md:col-span-2">
                <Switch defaultSelected>
                  <SwitchControl>
                    <SwitchThumb />
                  </SwitchControl>
                  <SwitchContent>Enable email notifications</SwitchContent>
                </Switch>
                <Switch>
                  <SwitchControl>
                    <SwitchThumb />
                  </SwitchControl>
                  <SwitchContent>Send weekly summary</SwitchContent>
                </Switch>
                <Checkbox defaultSelected>
                  <CheckboxControl>
                    <CheckboxIndicator />
                  </CheckboxControl>
                  <CheckboxContent>I agree to the terms</CheckboxContent>
                </Checkbox>
                <Checkbox>
                  <CheckboxControl>
                    <CheckboxIndicator />
                  </CheckboxControl>
                  <CheckboxContent>Subscribe to product updates</CheckboxContent>
                </Checkbox>
              </div>
            </CardContent>
            <Separator />
            <CardFooter className="justify-end gap-2">
              <Button variant="ghost">Cancel</Button>
              <Button variant="primary">Save</Button>
            </CardFooter>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Chips, avatars &amp; progress</CardTitle>
              <CardDescription>
                Status indicators and visual primitives
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex flex-wrap items-center gap-3">
                <Chip variant="primary">Primary</Chip>
                <Chip variant="secondary">Secondary</Chip>
                <Chip variant="tertiary">Tertiary</Chip>
                <Chip variant="soft">Soft</Chip>
                <Avatar>
                  <AvatarFallback>AL</AvatarFallback>
                </Avatar>
                <Avatar>
                  <AvatarFallback>GH</AvatarFallback>
                </Avatar>
                <Avatar>
                  <AvatarFallback>LT</AvatarFallback>
                </Avatar>
                <Spinner />
              </div>

              <div className="flex items-center gap-2 text-sm flex-wrap">
                <span>Press</span>
                <Kbd>⌘</Kbd>
                <Kbd>K</Kbd>
                <span>to open the command palette. Run</span>
                <Code>pnpm dev</Code>
                <span>to start.</span>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span>Daily quota</span>
                  <span style={{ color: "var(--muted)" }}>{progress}%</span>
                </div>
                <ProgressBar value={progress} maxValue={100} color="success">
                  <ProgressBarTrack>
                    <ProgressBarFill style={{ width: `${progress}%` }} />
                  </ProgressBarTrack>
                </ProgressBar>
                <div className="flex gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="secondary"
                    onPress={() => setProgress((p) => Math.max(0, p - 10))}
                  >
                    -10
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onPress={() => setProgress((p) => Math.min(100, p + 10))}
                  >
                    +10
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <Skeleton className="h-4 w-3/4 rounded" />
                <Skeleton className="h-4 w-1/2 rounded" />
                <Skeleton className="h-20 w-full rounded" />
              </div>

              <div className="flex justify-center pt-2">
                <Pagination>
                  <PaginationContent>
                    <PaginationItem>
                      <PaginationPrevious>Prev</PaginationPrevious>
                    </PaginationItem>
                    <PaginationItem>
                      <PaginationLink isActive>1</PaginationLink>
                    </PaginationItem>
                    <PaginationItem>
                      <PaginationLink>2</PaginationLink>
                    </PaginationItem>
                    <PaginationItem>
                      <PaginationLink>3</PaginationLink>
                    </PaginationItem>
                    <PaginationItem>
                      <PaginationNext>Next</PaginationNext>
                    </PaginationItem>
                  </PaginationContent>
                </Pagination>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
