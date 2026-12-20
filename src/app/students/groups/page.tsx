import Link from "next/link"
import { Input } from "@/components/ui/input"
import { getCourses } from "@/lib/courses"
import { getStudents } from "@/lib/actions/student"
import { GroupForm } from "./group-form"

export const dynamic = "force-dynamic"

function NameField({ name, label }: { name: string; label: string }) {
    return (
        <label className="min-w-0 flex-auto basis-40 space-y-2 text-sm">
            <span>{label}</span>
            <Input name={name} required maxLength={80} pattern=".*\S.*" />
        </label>
    )
}

export default async function GroupsPage() {
    const [courses, students] = await Promise.all([getCourses(), getStudents()])
    if (!courses) return <p>Courses will be available after the database update.</p>

    return (
        <div className="mx-auto max-w-4xl space-y-6">
            <Link href="/students" className="text-sm underline underline-offset-4">Back to students</Link>
            <h1 className="text-3xl font-semibold tracking-tight">Courses and groups</h1>
            <section className="glass space-y-4 rounded-xl p-5">
                <h2 className="font-medium">New course</h2>
                <GroupForm operation="course" label="Create course">
                    <NameField name="subject" label="Subject" />
                    <NameField name="course" label="Course name" />
                    <NameField name="group" label="First group" />
                </GroupForm>
                <p className="text-sm text-muted-foreground">Students can join several groups. Fees and attendance are still tracked per student.</p>
            </section>
            {courses.map(course => (
                <section key={course.id} className="glass divide-y rounded-xl px-5">
                    <header className="flex flex-wrap items-end justify-between gap-4 py-5">
                        <div className="min-w-0 break-words">
                            <p className="text-sm text-muted-foreground">{course.subject}</p>
                            <h2 className="text-xl font-semibold">{course.name}</h2>
                        </div>
                        <GroupForm label="Add group" operation="group">
                            <input type="hidden" name="courseId" value={course.id} />
                            <NameField name="group" label="Group name" />
                        </GroupForm>
                    </header>
                    {course.groups.map(group => {
                        const ids = new Set(group.enrolments.map(item => item.studentId))
                        const available = students.filter(student => !ids.has(student.id))
                        return (
                            <section key={group.id} aria-label={group.name} className="space-y-3 py-5">
                                <h3 className="break-words font-semibold">{group.name} ({ids.size})</h3>
                                {students.filter(student => ids.has(student.id)).map(student => (
                                    <div key={student.id} className="flex items-center justify-between gap-2 text-sm">
                                        <Link className="min-w-0 break-words underline" href={`/students/${student.id}`}>{student.name}</Link>
                                        <GroupForm operation="remove" label={`Remove ${student.name} from ${group.name}`}>
                                            <input type="hidden" name="groupId" value={group.id} />
                                            <input type="hidden" name="studentId" value={student.id} />
                                        </GroupForm>
                                    </div>
                                ))}
                                {!students.length && <Link className="text-sm underline" href="/students/new">Add your first student</Link>}
                                {available.length > 0 && (
                                    <GroupForm operation="enrol" label="Enrol">
                                        <input type="hidden" name="groupId" value={group.id} />
                                        <select name="studentId" aria-label={`Student for ${group.name}`} required defaultValue=""
                                            className="h-9 min-w-0 flex-1 rounded-md border bg-card px-2 text-sm">
                                            <option disabled value="">Choose a student</option>
                                            {available.map(student => (
                                                <option key={student.id} value={student.id}>{student.name}{student.parentName && ` · ${student.parentName}`}</option>
                                            ))}
                                        </select>
                                    </GroupForm>
                                )}
                            </section>
                        )
                    })}
                </section>
            ))}
        </div>
    )
}
